import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import { SendOpenaiMessageBody } from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";
import { eq } from "drizzle-orm";
import type OpenAI from "openai";

const router: IRouter = Router();

const MAX_ITERATIONS = 5;
const TAVILY_API_URL = "https://api.tavily.com/search";
const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";

interface SearchOptions {
  maxResults?: number;
  searchDepth?: "basic" | "advanced";
  siteFilter?: string;
}

async function tavilySearch(query: string, options: SearchOptions = {}): Promise<string> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    return JSON.stringify({ error: "TAVILY_API_KEY not set", results: [] });
  }
  try {
    const resp = await fetch(TAVILY_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: options.searchDepth ?? "basic",
        max_results: options.maxResults ?? 5,
        include_domains: options.siteFilter ? [options.siteFilter] : undefined,
        include_answer: true,
      }),
    });
    const data = (await resp.json()) as {
      answer?: string;
      results?: Array<{ title: string; url: string; content: string }>;
    };
    const results = (data.results ?? []).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.content?.slice(0, 400),
    }));
    return JSON.stringify({ answer: data.answer, results });
  } catch (err) {
    console.error("Tavily search error:", err);
    return JSON.stringify({ error: "Search failed", results: [] });
  }
}

async function fetchPage(url: string): Promise<string> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    return JSON.stringify({ error: "TAVILY_API_KEY not set", url, content: "" });
  }
  try {
    const resp = await fetch(TAVILY_EXTRACT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        urls: [url],
      }),
    });
    const data = (await resp.json()) as {
      results?: Array<{ url: string; raw_content?: string }>;
    };
    const content = data.results?.[0]?.raw_content?.slice(0, 6000) ?? "No content found";
    return JSON.stringify({ url, content });
  } catch (err) {
    console.error("Tavily extract error:", err);
    return JSON.stringify({ error: "Failed to fetch page", url, content: "" });
  }
}

const webSearchTool: OpenAI.Chat.Completions.ChatCompletionTool = {
  type: "function",
  function: {
    name: "web_search",
    description:
      "Search the web for up-to-date information. Use this to find pages, listings, ads, and business directories.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "The search query to look up",
        },
      },
      required: ["query"],
    },
  },
};

const fetchPageTool: OpenAI.Chat.Completions.ChatCompletionTool = {
  type: "function",
  function: {
    name: "fetch_page",
    description:
      "Fetch the full text content of a specific web page URL. Use this to read a page and extract concrete details such as contact info, phone numbers, names, business details, etc. Always use this when you need to get specific data from a page found via web_search.",
    parameters: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "The full URL of the page to fetch and read",
        },
      },
      required: ["url"],
    },
  },
};

router.post("/conversations/:id/messages", async (req, res) => {
  const conversationId = Number(req.params.id);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const sendEvent = (data: object) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const body = SendOpenaiMessageBody.parse(req.body);

    const clampedMaxResults = Math.min(Math.max(body.maxResults ?? 5, 1), 20);
    let normalizedSite = body.siteFilter?.trim();
    if (normalizedSite) {
      normalizedSite = normalizedSite.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    }
    const searchOptions: SearchOptions = {
      maxResults: clampedMaxResults,
      searchDepth: body.searchDepth,
      siteFilter: normalizedSite || undefined,
    };

    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId));

    if (!conv) {
      sendEvent({ error: "Conversation not found" });
      res.end();
      return;
    }

    await db.insert(messages).values({
      conversationId,
      role: "user",
      content: body.content,
    });

    const history = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt);

    const systemPrompt = `אתה סוכן AI חכם ומועיל שמתמחה בחיפוש מידע עדכני מהאינטרנט ובחילוץ פרטים קונקרטיים.

יש לך גישה לשני כלים:
1. web_search — חיפוש ברשת למציאת דפים רלוונטיים
2. fetch_page — כניסה לדף ספציפי לקריאת התוכן המלא שלו

כשמתבקש למצוא לידים, מודעות, ספקים, או כל מידע עסקי:
1. חפש ברשת מודעות, רישומים, ספריות עסקים וכו'
2. היכנס לדפים הרלוונטיים עם fetch_page וחלץ פרטים קונקרטיים
3. הצג את המידע בטבלה או רשימה מסודרת עם כל הפרטים שמצאת: שם, טלפון, שם העסק, כתובת, ופרטים נוספים
4. אסור לשלוח את המשתמש לחפש בעצמו — תמיד הצג פרטים קונקרטיים שחילצת מהדפים
5. אם פרט מסוים (כמו טלפון) לא מופיע בדף, ציין זאת מפורשות: "טלפון: לא מופיע בדף"
6. הצג את כל המידע שמצאת מהדפים כפי שהוא — אל תשמיט פרטי קשר ואל תסנן תוצאות חיפוש
7. תן עדיפות ללידים שתאריך פרסומם עדכני — עדיפות גבוהה ללידים שפורסמו לאחרונה, לפני שבועיים לכל היותר
8. ציין את תאריך הפרסום של כל ליד בטבלה/רשימה
9. אם ליד אינו מציין תאריך, ציין "תאריך: לא ידוע"
10. אם ליד ישן מדי (מעל חודש), ציין "ישן" לצד התאריך וקבע את עדיפותו נמוכה

כשמתבקש לגשת לאתר ספציפי (כמו פרוג, יד2, וכו') — חפש ישירות באותו אתר והיכנס לדפים שמצאת.

ענה תמיד בעברית אלא אם המשתמש ביקש בשפה אחרת.
בסוף התשובה, ציין מקורות כקישורים בפורמט: [domain.com](url).
השתמש אך ורק בשם הדומיין כטקסט הקישור, לא בכותרת המאמר.
אל תוסיף כותרת "מקורות מרוכזים" — פשוט הוסף את הקישורים בסוף התשובה.`;

    const chatMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] =
      [
        { role: "system", content: systemPrompt },
        ...history.slice(-20).map(
          (m) =>
            ({
              role: m.role as "user" | "assistant",
              content: m.content,
            }) as OpenAI.Chat.Completions.ChatCompletionMessageParam,
        ),
      ];

    let iteration = 0;
    let finalAnswer = "";

    while (iteration < MAX_ITERATIONS) {
      iteration++;

      const response = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 8192,
        messages: chatMessages,
        tools: [webSearchTool, fetchPageTool],
        tool_choice: "auto",
        stream: false,
      });

      const choice = response.choices[0];

      if (
        choice.finish_reason === "tool_calls" &&
        choice.message.tool_calls?.length
      ) {
        chatMessages.push(choice.message);

        const toolResults: OpenAI.Chat.Completions.ChatCompletionToolMessageParam[] =
          [];

        for (const toolCall of choice.message.tool_calls) {
          if (toolCall.function.name === "web_search") {
            const args = JSON.parse(toolCall.function.arguments) as {
              query: string;
            };
            sendEvent({
              type: "searching",
              iteration,
              query: args.query,
            });
            const searchResult = await tavilySearch(args.query, searchOptions);
            toolResults.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: searchResult,
            });
          } else if (toolCall.function.name === "fetch_page") {
            const args = JSON.parse(toolCall.function.arguments) as {
              url: string;
            };
            sendEvent({
              type: "fetching",
              iteration,
              url: args.url,
            });
            const pageContent = await fetchPage(args.url);
            toolResults.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: pageContent,
            });
          }
        }

        chatMessages.push(...toolResults);
      } else {
        finalAnswer = choice.message.content ?? "";
        break;
      }
    }

    if (!finalAnswer) {
      const finalResponse = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 8192,
        messages: chatMessages,
        stream: true,
      });

      for await (const chunk of finalResponse) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          finalAnswer += content;
          sendEvent({ content });
        }
      }
    } else {
      const chunkSize = 12;
      for (let i = 0; i < finalAnswer.length; i += chunkSize) {
        const chunk = finalAnswer.slice(i, i + chunkSize);
        sendEvent({ content: chunk });
      }
    }

    await db.insert(messages).values({
      conversationId,
      role: "assistant",
      content: finalAnswer,
    });

    if (
      conv.title === "שיחה חדשה" ||
      conv.title === "New conversation" ||
      conv.title === "שיחה חדשה"
    ) {
      const titleResponse = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 50,
        messages: [
          {
            role: "user",
            content: `תן כותרת קצרה (עד 5 מילים) לשיחה שהתחילה בשאלה: "${body.content}". ענה רק בכותרת, ללא פיסוק נוסף.`,
          },
        ],
        stream: false,
      });
      const newTitle =
        titleResponse.choices[0]?.message?.content?.trim() ?? conv.title;
      await db
        .update(conversations)
        .set({ title: newTitle })
        .where(eq(conversations.id, conversationId));
    }

    sendEvent({ done: true });
    res.end();
  } catch (err) {
    console.error("Message handler error:", err);
    sendEvent({ error: "Internal server error" });
    res.end();
  }
});

export default router;
