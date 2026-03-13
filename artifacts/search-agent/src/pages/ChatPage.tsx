import { useEffect, useRef } from "react";
import { useParams } from "wouter";
import { useGetOpenaiConversation } from "@workspace/api-client-react";
import { useChatStream } from "@/hooks/use-chat-stream";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { ChatInput } from "@/components/chat/ChatInput";
import { Loader2, Search as SearchIcon, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface ChatPageProps {
  hideMobileHeader?: boolean;
}

export function ChatPage({ hideMobileHeader }: ChatPageProps) {
  const { id } = useParams<{ id: string }>();
  const conversationId = parseInt(id || "0", 10);
  
  const { data: conversation, isLoading } = useGetOpenaiConversation(conversationId);
  const { sendMessage, isStreaming, streamingText, searchStatus } = useChatStream(conversationId);
  
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [conversation?.messages, streamingText, searchStatus]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="font-medium animate-pulse">טוען שיחה...</p>
        </div>
      </div>
    );
  }

  if (!conversation) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <p className="text-muted-foreground">השיחה לא נמצאה.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-background relative">
      {/* Header - hidden on mobile when MobileHeader is used */}
      <header className={cn(
        "h-16 shrink-0 border-b border-border/50 bg-background/80 backdrop-blur-md flex items-center px-6 sticky top-0 z-10",
        hideMobileHeader && "hidden md:flex"
      )}>
        <h2 className="font-display font-medium text-foreground truncate">{conversation.title}</h2>
      </header>

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto pt-8 pb-32">
        <div className="flex flex-col gap-8 pb-4">
          <AnimatePresence initial={false}>
            {conversation.messages.map((msg) => (
              <MessageBubble 
                key={msg.id} 
                role={msg.role as "user" | "assistant"} 
                content={msg.content} 
              />
            ))}
            
            {/* Active Streaming Message */}
            {isStreaming && (
              <div className="flex flex-col gap-4">
                {/* Search Status Indicator */}
                {searchStatus && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="max-w-4xl mx-auto w-full px-4"
                  >
                    <div className="flex items-center gap-3 px-4 py-2 bg-primary/10 text-primary border border-primary/20 rounded-xl w-fit mr-14">
                      {searchStatus.type === "fetching" ? (
                        <FileText className="w-4 h-4 animate-pulse" />
                      ) : (
                        <SearchIcon className="w-4 h-4 animate-spin-slow" />
                      )}
                      <span className="text-sm font-medium">
                        {searchStatus.type === "fetching" ? (
                          <>קורא דף (סיבוב {searchStatus.iteration}/5): <span className="opacity-80 dir-ltr inline-block">{searchStatus.url}</span></>
                        ) : (
                          <>מחפש ברשת (סיבוב {searchStatus.iteration}/5): <span className="opacity-80">{searchStatus.query}</span></>
                        )}
                      </span>
                    </div>
                  </motion.div>
                )}
                
                {/* Streaming Text */}
                {streamingText && (
                  <MessageBubble 
                    role="assistant" 
                    content={streamingText} 
                    isStreaming={true} 
                  />
                )}
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Input Area */}
      <div className="absolute bottom-0 left-0 right-0 z-20">
        <ChatInput onSend={sendMessage} disabled={isStreaming} />
      </div>
    </div>
  );
}
