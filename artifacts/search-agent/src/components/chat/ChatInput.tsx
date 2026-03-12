import { useState, useRef, useEffect } from "react";
import { SendHorizontal, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = () => {
    if (!input.trim() || disabled) return;
    onSend(input.trim());
    setInput("");
    
    // Reset height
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
    // Auto-resize
    const target = e.target;
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 200)}px`;
  };

  return (
    <div className="p-4 bg-gradient-to-t from-background via-background to-transparent pb-8">
      <div className="max-w-4xl mx-auto relative group">
        <div className="absolute -inset-1 bg-gradient-to-r from-primary/30 to-accent/30 rounded-3xl blur opacity-25 group-focus-within:opacity-60 transition duration-500"></div>
        <div className="relative flex items-end gap-2 bg-card border-2 border-border focus-within:border-primary/50 rounded-3xl p-2 shadow-xl transition-colors">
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
      <p className="text-center text-xs text-muted-foreground mt-4 font-medium">
        הסוכן יכול לעשות טעויות. אנא אמת מידע חשוב מהמקורות המצורפים.
      </p>
    </div>
  );
}
