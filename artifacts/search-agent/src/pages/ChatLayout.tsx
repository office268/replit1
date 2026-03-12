import { AppSidebar } from "@/components/layout/AppSidebar";
import { ChatPage } from "@/pages/ChatPage";
import { useParams } from "wouter";

export function ChatLayout() {
  const { id } = useParams<{ id: string }>();
  const conversationId = parseInt(id || "0", 10);

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/30">
      <AppSidebar currentConversationId={conversationId} />
      <ChatPage />
    </div>
  );
}
