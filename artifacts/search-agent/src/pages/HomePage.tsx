import { AppSidebar } from "@/components/layout/AppSidebar";
import { WelcomeScreen } from "@/components/chat/WelcomeScreen";

export function HomePage() {
  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/30">
      <AppSidebar />
      <WelcomeScreen />
    </div>
  );
}
