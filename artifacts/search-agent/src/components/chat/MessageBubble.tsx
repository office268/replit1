import { Bot, User, Link as LinkIcon, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

interface MessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

export function MessageBubble({ role, content, isStreaming }: MessageBubbleProps) {
  const isUser = role === "user";

  // Extract Markdown Links to display as source chips at the bottom
  const extractSources = (text: string) => {
    const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
    const sources: { title: string; url: string }[] = [];
    let match;
    while ((match = linkRegex.exec(text)) !== null) {
      if (!sources.find(s => s.url === match[2])) {
        sources.push({ title: match[1], url: match[2] });
      }
    }
    return sources;
  };

  const sources = extractSources(content);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex w-full gap-4 max-w-4xl mx-auto px-4",
        isUser ? "flex-row-reverse" : "flex-row"
      )}
    >
      {/* Avatar */}
      <div className={cn(
        "w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center shadow-sm",
        isUser 
          ? "bg-secondary text-secondary-foreground" 
          : "bg-gradient-to-br from-primary to-accent text-white shadow-primary/20"
      )}>
        {isUser ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
      </div>

      {/* Content */}
      <div className={cn(
        "flex flex-col gap-2 max-w-[85%]",
        isUser ? "items-end" : "items-start"
      )}>
        <div className={cn(
          "px-5 py-4 rounded-2xl",
          isUser 
            ? "bg-secondary text-secondary-foreground rounded-tr-sm" 
            : "bg-card border border-border/50 text-card-foreground shadow-sm rounded-tl-sm"
        )}>
          {isUser ? (
            <p className="whitespace-pre-wrap leading-relaxed">{content}</p>
          ) : (
            <div className="prose prose-invert max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {content}
              </ReactMarkdown>
              {isStreaming && (
                <span className="inline-block w-2 h-4 bg-primary ml-1 animate-pulse align-middle" />
              )}
            </div>
          )}
        </div>

        {/* Source Chips */}
        {!isUser && sources.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {sources.map((source, idx) => (
              <a 
                key={idx}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary/50 border border-border/50 text-xs text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/30 transition-all shadow-sm"
              >
                <LinkIcon className="w-3 h-3" />
                <span className="max-w-[150px] truncate">{source.title}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
