import { useState } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { MobileHeader } from "@/components/layout/MobileHeader";
import { ChatPage } from "@/pages/ChatPage";
import { useParams } from "wouter";
import { useGetOpenaiConversation } from "@workspace/api-client-react";

export function ChatLayout() {
  const { id } = useParams<{ id: string }>();
  const conversationId = parseInt(id || "0", 10);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { data: conversation } = useGetOpenaiConversation(conversationId);

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/30">
      <AppSidebar
        currentConversationId={conversationId}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <MobileHeader
          onMenuClick={() => setSidebarOpen(true)}
          title={conversation?.title}
        />
        <ChatPage hideMobileHeader />
      </div>
    </div>
  );
}
