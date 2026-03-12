import { useState, useRef } from "react";
import { SendHorizontal, Loader2, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SearchParams } from "@/hooks/use-chat-stream";
import { AnimatePresence, motion } from "framer-motion";

interface ChatInputProps {
  onSend: (message: string, params: SearchParams) => void;
  disabled?: boolean;
}

const SITE_PRESETS = [
  { value: "", label: "כל האינטרנט" },
  { value: "google.com", label: "Google" },
  { value: "wikipedia.org", label: "Wikipedia" },
  { value: "ynet.co.il", label: "Ynet" },
  { value: "walla.co.il", label: "Walla" },
  { value: "mako.co.il", label: "Mako" },
  { value: "globes.co.il", label: "Globes" },
  { value: "__custom__", label: "אחר..." },
];

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [input, setInput] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [siteFilter, setSiteFilter] = useState("");
  const [customSite, setCustomSite] = useState("");
  const [maxResults, setMaxResults] = useState(5);
  const [searchDepth, setSearchDepth] = useState<"basic" | "advanced">("basic");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const effectiveSite = siteFilter === "__custom__" ? customSite : siteFilter;

  const handleSubmit = () => {
    if (!input.trim() || disabled) return;
    onSend(input.trim(), {
      siteFilter: effectiveSite || undefined,
      maxResults,
      searchDepth,
    });
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const target = e.target;
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 200)}px`;
  };

  const hasCustomSettings = !!effectiveSite || maxResults !== 5 || searchDepth !== "basic";

  return (
    <div className="p-4 bg-gradient-to-t from-background via-background to-transparent pb-8">
      <div className="max-w-4xl mx-auto relative group">
        <div className="absolute -inset-1 bg-gradient-to-r from-primary/30 to-accent/30 rounded-3xl blur opacity-25 group-focus-within:opacity-60 transition duration-500"></div>
        <div className="relative bg-card border-2 border-border focus-within:border-primary/50 rounded-3xl shadow-xl transition-colors overflow-hidden">
          <AnimatePresence>
            {showSettings && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pt-3 pb-2 border-b border-border/50 flex flex-col gap-2">
                  <div className="flex flex-wrap gap-2 items-center">
                    <label className="text-xs text-muted-foreground font-medium w-20 shrink-0">אתר:</label>
                    <select
                      value={siteFilter}
                      onChange={(e) => setSiteFilter(e.target.value)}
                      className="flex-1 min-w-[140px] h-8 rounded-lg bg-background border border-border/70 text-foreground text-xs px-2 focus:outline-none focus:border-primary/50"
                    >
                      {SITE_PRESETS.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                    {siteFilter === "__custom__" && (
                      <input
                        type="text"
                        value={customSite}
                        onChange={(e) => setCustomSite(e.target.value)}
                        placeholder="example.com"
                        className="flex-1 min-w-[140px] h-8 rounded-lg bg-background border border-border/70 text-foreground text-xs px-2 focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground"
                        dir="ltr"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 items-center">
                    <label className="text-xs text-muted-foreground font-medium w-20 shrink-0">כמות דפים:</label>
                    <select
                      value={maxResults}
                      onChange={(e) => setMaxResults(Number(e.target.value))}
                      className="flex-1 min-w-[140px] h-8 rounded-lg bg-background border border-border/70 text-foreground text-xs px-2 focus:outline-none focus:border-primary/50"
                    >
                      <option value={3}>3 דפים</option>
                      <option value={5}>5 דפים (ברירת מחדל)</option>
                      <option value={10}>10 דפים</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2 items-center">
                    <label className="text-xs text-muted-foreground font-medium w-20 shrink-0">עומק:</label>
                    <select
                      value={searchDepth}
                      onChange={(e) => setSearchDepth(e.target.value as "basic" | "advanced")}
                      className="flex-1 min-w-[140px] h-8 rounded-lg bg-background border border-border/70 text-foreground text-xs px-2 focus:outline-none focus:border-primary/50"
                    >
                      <option value="basic">בסיסי (מהיר)</option>
                      <option value="advanced">מעמיק (מדויק יותר)</option>
                    </select>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-end gap-2 p-2">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={cn(
                "shrink-0 w-10 h-10 flex items-center justify-center rounded-xl transition-all duration-200 relative",
                showSettings || hasCustomSettings
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              )}
              title="הגדרות חיפוש"
            >
              <Settings2 className="w-4 h-4" />
              {hasCustomSettings && !showSettings && (
                <span className="absolute top-1 right-1 w-2 h-2 bg-primary rounded-full" />
              )}
            </button>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              placeholder="שאל אותי משהו, ואחפש עבורך ברשת..."
              disabled={disabled}
              className="flex-1 max-h-[200px] min-h-[44px] bg-transparent text-foreground placeholder:text-muted-foreground resize-none focus:outline-none py-3 px-4 text-base leading-relaxed disabled:opacity-50"
              rows={1}
            />
            <button
              onClick={handleSubmit}
              disabled={!input.trim() || disabled}
              className={cn(
                "shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl transition-all duration-300",
                input.trim() && !disabled
                  ? "bg-primary text-primary-foreground shadow-lg hover:scale-105 active:scale-95"
                  : "bg-secondary text-muted-foreground cursor-not-allowed"
              )}
            >
              {disabled && !input.trim() ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <SendHorizontal className="w-5 h-5 -translate-x-0.5" />
              )}
            </button>
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground mt-4 font-medium">
        הסוכן יכול לעשות טעויות. אנא אמת מידע חשוב מהמקורות המצורפים.
      </p>
    </div>
  );
}
