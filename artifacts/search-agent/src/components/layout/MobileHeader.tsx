import { Menu, Zap } from "lucide-react";

interface MobileHeaderProps {
  onMenuClick: () => void;
  title?: string;
}

export function MobileHeader({ onMenuClick, title }: MobileHeaderProps) {
  return (
    <header className="md:hidden h-14 shrink-0 border-b border-border/50 bg-background/80 backdrop-blur-md flex items-center px-4 gap-3 sticky top-0 z-10">
      <button
        onClick={onMenuClick}
        className="p-2 rounded-lg text-muted-foreground hover:bg-accent/50 transition-colors"
      >
        <Menu className="w-5 h-5" />
      </button>
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center shrink-0">
          <Zap className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-display font-medium text-foreground truncate">
          {title || "סוכן חיפוש AI"}
        </span>
      </div>
    </header>
  );
}
