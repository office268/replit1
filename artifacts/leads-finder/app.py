import os
import json
import streamlit as st
import pandas as pd
from datetime import datetime, date

st.set_page_config(
    page_title="מאתר לידים — צלמות בת מצווה",
    page_icon="📸",
    layout="wide"
)

TAVILY_KEY = os.environ.get("TAVILY_API_KEY", "")
FIRECRAWL_KEY = os.environ.get("FIRECRAWL_API_KEY", "")
OPENAI_BASE_URL = os.environ.get("AI_INTEGRATIONS_OPENAI_BASE_URL", "")
OPENAI_KEY = os.environ.get("AI_INTEGRATIONS_OPENAI_API_KEY", "")

SEARCH_QUERIES = [
    'site:prog.co.il "מחפשת צלמת" "בת מצווה"',
    'site:prog.co.il "דרושה צלמת" "בת מצווה"',
    'site:prog.co.il "מחפש צלמת" "בת מצווה"',
    'site:prog.co.il "צריכה צלמת" "בת מצווה"',
    'site:prog.co.il "מחפשת צלמ" "בת מצווה"',
]

EXTRACTION_PROMPT = f"""אתה עוזר לחילוץ לידים לצילום בת מצווה מתוכן דף אינטרנט.
תאריך היום הוא: {datetime.now().strftime('%d/%m/%Y')}.

המשימה: חלץ את פרטי הליד אם הדף מכיל בקשה של לקוח/ה שמחפש/ת צלמ/ת לבת מצווה.

חלץ את הפרטים הבאים:
- שם_לקוח: שם האדם שמחפש שירות (לקוח בלבד, לא צלמ/ת)
- תאריך_אירוע: תאריך האירוע בפורמט DD/MM/YYYY (אם ידוע)
- מיקום: עיר/אזור האירוע
- תיאור: תיאור קצר של הצורך (עד 80 תווים)
- טלפון: מספר טלפון אם מופיע
- מייל: כתובת מייל אם מופיעה
- תאריך_פרסום: תאריך פרסום הבקשה אם מופיע

החזר null בכל אחד מהמקרים הבאים:
1. הדף הוא פרסום של צלמ/ת שמציע/ה שירותים — לא ליד.
2. תאריך האירוע כבר עבר (לפני {datetime.now().strftime('%d/%m/%Y')}).
3. הדף לא קשור לחיפוש צלמ/ת לבת מצווה.

החזר JSON בלבד (ללא הסברים) באחד מהפורמטים:
{{"שם_לקוח": "...", "תאריך_אירוע": "...", "מיקום": "...", "תיאור": "...", "טלפון": "...", "מייל": "...", "תאריך_פרסום": "..."}}
או:
{{"result": null}}
"""


def check_config():
    missing = []
    if not TAVILY_KEY:
        missing.append("TAVILY_API_KEY")
    if not FIRECRAWL_KEY:
        missing.append("FIRECRAWL_API_KEY")
    if not OPENAI_KEY:
        missing.append("AI_INTEGRATIONS_OPENAI_API_KEY")
    return missing


def search_urls(max_results_per_query=7, days=7):
    from tavily import TavilyClient
    client = TavilyClient(api_key=TAVILY_KEY)
    urls = []
    seen = set()
    for query in SEARCH_QUERIES:
        try:
            response = client.search(
                query,
                max_results=max_results_per_query,
                days=days,
                search_depth="basic"
            )
            for r in response.get("results", []):
                url = r.get("url", "")
                if url and url not in seen and "prog.co.il" in url:
                    seen.add(url)
                    urls.append(url)
        except Exception as e:
            st.warning(f"שגיאת חיפוש עבור '{query}': {e}")
    return urls


def scrape_page(url):
    from firecrawl import FirecrawlApp
    app = FirecrawlApp(api_key=FIRECRAWL_KEY)
    try:
        result = app.scrape_url(url, formats=["markdown"])
        if hasattr(result, "markdown") and result.markdown:
            return result.markdown
        if isinstance(result, dict):
            return result.get("markdown", result.get("content", ""))
        return str(result) if result else ""
    except Exception as e:
        st.warning(f"שגיאת scraping: {e}")
        return ""


def extract_lead(content, url):
    from openai import OpenAI
    kwargs = {"api_key": OPENAI_KEY}
    if OPENAI_BASE_URL:
        kwargs["base_url"] = OPENAI_BASE_URL
    client = OpenAI(**kwargs)
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": EXTRACTION_PROMPT},
                {"role": "user", "content": f"URL: {url}\n\nתוכן הדף:\n{content[:5000]}"}
            ],
            max_tokens=400,
            temperature=0,
            response_format={"type": "json_object"},
        )
        raw = response.choices[0].message.content.strip()
        if not raw:
            return None
        data = json.loads(raw)
        if data is None:
            return None
        if isinstance(data, dict) and data.get("result") is None and len(data) == 1:
            return None
        if not isinstance(data, dict) or not data.get("שם_לקוח"):
            return None
        event_date_str = data.get("תאריך_אירוע", "")
        if event_date_str:
            for fmt in ("%d/%m/%Y", "%d.%m.%Y", "%Y-%m-%d"):
                try:
                    event_dt = datetime.strptime(event_date_str, fmt).date()
                    if event_dt < date.today():
                        return None
                    break
                except ValueError:
                    continue
        data["קישור"] = url
        return data
    except json.JSONDecodeError:
        return None
    except Exception as e:
        st.warning(f"שגיאת LLM: {e}")
        return None


def main():
    st.title("📸 מאתר לידים — צלמות בת מצווה")
    st.caption(f"מחפש ב-prog.co.il בקשות לקוחות | תאריך היום: {datetime.now().strftime('%d/%m/%Y')}")

    missing = check_config()
    if missing:
        st.error(f"חסרים מפתחות API: {', '.join(missing)}")
        st.stop()

    with st.sidebar:
        st.header("⚙️ הגדרות חיפוש")
        days_back = st.slider("ימים אחורה לחיפוש", 1, 30, 7)
        max_results = st.slider("תוצאות מקסימליות לשאילתה", 3, 15, 7)
        st.divider()
        st.markdown("**שאילתות חיפוש:**")
        for q in SEARCH_QUERIES:
            st.code(q, language=None)

    col1, col2 = st.columns([3, 1])
    with col1:
        run_search = st.button("🔍 חפש לידים עכשיו", type="primary", use_container_width=True)
    with col2:
        st.metric("ימים אחורה", days_back)

    if run_search:
        leads = []
        all_urls = []

        with st.status("🔎 מחפש ב-Tavily...", expanded=True) as status:
            urls = search_urls(max_results_per_query=max_results, days=days_back)
            all_urls = urls
            st.write(f"✅ נמצאו **{len(urls)}** קישורים מ-prog.co.il")

            if not urls:
                status.update(label="לא נמצאו קישורים רלוונטיים.", state="error")
                st.warning("נסה להרחיב את טווח הימים או לשנות את שאילתות החיפוש.")
                return

            status.update(label=f"📄 קורא {len(urls)} דפים ומחלץ לידים...")
            progress = st.progress(0, text="מתחיל...")

            for i, url in enumerate(urls):
                short_url = url.split("prog.co.il")[-1][:60] if "prog.co.il" in url else url[:60]
                progress.progress((i + 1) / len(urls), text=f"קורא: {short_url}...")

                content = scrape_page(url)
                if content:
                    lead = extract_lead(content, url)
                    if lead:
                        leads.append(lead)
                        st.write(f"✅ ליד נמצא: **{lead.get('שם_לקוח', 'לא ידוע')}** — {lead.get('מיקום', '')}")

            status.update(
                label=f"✅ הסתיים! נמצאו {len(leads)} לידים מתוך {len(urls)} דפים.",
                state="complete"
            )

        st.divider()

        if leads:
            st.success(f"✅ נמצאו **{len(leads)}** לידים רלוונטיים")

            df = pd.DataFrame(leads)

            column_order = ["שם_לקוח", "תאריך_אירוע", "מיקום", "טלפון", "מייל", "תאריך_פרסום", "תיאור", "קישור"]
            column_order = [c for c in column_order if c in df.columns]
            df = df[column_order]

            st.dataframe(
                df,
                use_container_width=True,
                column_config={
                    "קישור": st.column_config.LinkColumn("קישור", display_text="פתח"),
                    "טלפון": st.column_config.TextColumn("📞 טלפון"),
                    "מייל": st.column_config.TextColumn("📧 מייל"),
                    "שם_לקוח": st.column_config.TextColumn("👤 שם לקוח"),
                    "תאריך_אירוע": st.column_config.TextColumn("📅 תאריך אירוע"),
                    "מיקום": st.column_config.TextColumn("📍 מיקום"),
                    "תאריך_פרסום": st.column_config.TextColumn("🗓️ תאריך פרסום"),
                    "תיאור": st.column_config.TextColumn("תיאור", width="large"),
                }
            )

            csv = df.to_csv(index=False, encoding="utf-8-sig").encode("utf-8-sig")
            st.download_button(
                label="📥 הורד כ-CSV",
                data=csv,
                file_name=f"leads_{datetime.now().strftime('%Y%m%d_%H%M')}.csv",
                mime="text/csv"
            )

            with st.expander(f"📋 כל הקישורים שנסרקו ({len(all_urls)})"):
                for u in all_urls:
                    st.write(u)
        else:
            st.warning("לא נמצאו לידים רלוונטיים השבוע.")
            st.info("💡 טיפ: נסה להרחיב את טווח הימים בסרגל הצד.")

            with st.expander(f"📋 דפים שנסרקו ({len(all_urls)})"):
                for u in all_urls:
                    st.write(u)


if __name__ == "__main__":
    main()
