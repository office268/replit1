import { Link, useLocation } from "wouter";
import { Plus, MessageSquare, Trash2, Search, Zap, X } from "lucide-react";
import { useListOpenaiConversations, useCreateOpenaiConversation, useDeleteOpenaiConversation } from "@workspace/api-client-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface AppSidebarProps {
  currentConversationId?: number;
  isOpen?: boolean;
  onClose?: () => void;
}

export function AppSidebar({ currentConversationId, isOpen, onClose }: AppSidebarProps) {
  const [, setLocation] = useLocation();
  const { data: conversations, isLoading } = useListOpenaiConversations();
  const createMutation = useCreateOpenaiConversation();
  const deleteMutation = useDeleteOpenaiConversation();

  const handleNewConversation = async () => {
    try {
      const newConv = await createMutation.mutateAsync({ data: { title: "שיחה חדשה" } });
      setLocation(`/chat/${newConv.id}`);
      onClose?.();
    } catch (e) {
      console.error("Failed to create conversation", e);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (confirm("למחוק את השיחה הזו?")) {
      await deleteMutation.mutateAsync({ id });
      if (currentConversationId === id) {
        setLocation("/");
      }
    }
  };

  const handleConversationClick = () => {
    onClose?.();
  };

  const sidebarContent = (
    <div className={cn(
      "bg-sidebar border-e border-sidebar-border flex flex-col h-screen shrink-0 relative z-30",
      "w-72 shadow-[4px_0_24px_rgba(0,0,0,0.2)]"
    )}>
      <div className="p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20">
          <Zap className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1">
          <h1 className="font-display font-semibold text-lg text-sidebar-foreground">סוכן חיפוש AI</h1>
          <p className="text-xs text-muted-foreground">מופעל ע״י Tavily & GPT</p>
        </div>
        <button
          onClick={onClose}
          className="md:hidden p-2 rounded-lg text-muted-foreground hover:bg-sidebar-accent/50 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 pb-4">
        <button
          onClick={handleNewConversation}
          disabled={createMutation.isPending}
          className={cn(
            "w-full flex items-center gap-2 px-4 py-3 rounded-xl font-medium text-sm transition-all duration-300",
            "bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20",
            "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          )}
        >
          <Plus className="w-4 h-4" />
          {createMutation.isPending ? "יוצר שיחה..." : "שיחה חדשה"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
        <h2 className="px-3 text-xs font-medium text-sidebar-foreground/50 mb-2 mt-4 uppercase tracking-wider">
          היסטוריית שיחות
        </h2>
        
        {isLoading ? (
          <div className="space-y-2 px-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-12 bg-sidebar-accent/50 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : conversations?.length === 0 ? (
          <div className="px-4 py-8 text-center text-muted-foreground flex flex-col items-center">
            <Search className="w-8 h-8 mb-3 opacity-20" />
            <p className="text-sm">אין שיחות קודמות</p>
          </div>
        ) : (
          <AnimatePresence>
            {conversations?.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(conv => {
              const isActive = conv.id === currentConversationId;
              return (
                <motion.div
                  key={conv.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                >
                  <Link 
                    href={`/chat/${conv.id}`}
                    onClick={handleConversationClick}
                    className={cn(
                      "group flex items-center gap-3 w-full p-3 rounded-xl transition-all duration-200",
                      isActive 
                        ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm" 
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                    )}
                  >
                    <MessageSquare className={cn("w-4 h-4 shrink-0", isActive ? "text-primary" : "opacity-50")} />
                    <div className="flex-1 text-start overflow-hidden">
                      <p className="text-sm font-medium truncate">{conv.title || "שיחה ללא שם"}</p>
                      <p className="text-[10px] opacity-50 mt-0.5">
                        {format(new Date(conv.createdAt), "dd/MM/yyyy HH:mm")}
                      </p>
                    </div>
                    <button
                      onClick={(e) => handleDelete(e, conv.id)}
                      className={cn(
                        "opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all",
                        isActive && "opacity-100"
                      )}
                      title="מחק שיחה"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </Link>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="hidden md:block">
        {sidebarContent}
      </div>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 z-20 md:hidden"
              onClick={onClose}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed inset-y-0 right-0 z-30 md:hidden"
            >
              {sidebarContent}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
