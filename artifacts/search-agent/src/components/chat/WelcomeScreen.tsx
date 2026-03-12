import { Search, Globe, Zap, ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import { useCreateOpenaiConversation } from "@workspace/api-client-react";
import { useLocation } from "wouter";

export function WelcomeScreen() {
  const [, setLocation] = useLocation();
  const createMutation = useCreateOpenaiConversation();

  const startChat = async () => {
    const newConv = await createMutation.mutateAsync({ data: { title: "שיחה חדשה" } });
    setLocation(`/chat/${newConv.id}`);
  };

  const features = [
    { icon: Globe, title: "חיפוש בזמן אמת", desc: "סורק את הרשת למציאת המידע העדכני ביותר" },
    { icon: Zap, title: "סיכום חכם", desc: "מנתח מאמרים מרובים ומפיק תשובה מרוכזת" },
    { icon: Search, title: "ציון מקורות", desc: "מצרף קישורים מדויקים למידע שנמצא" },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-background/50 relative">
      {/* Decorative background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      
      <div className="max-w-2xl w-full mx-auto px-6 py-8 md:py-0 md:min-h-full md:flex md:flex-col md:items-center md:justify-center relative z-10 flex flex-col items-center text-center">
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="w-16 h-16 md:w-24 md:h-24 rounded-2xl md:rounded-3xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-2xl shadow-primary/20 mb-6 md:mb-8 relative"
        >
          <div className="absolute inset-0 bg-white/20 rounded-2xl md:rounded-3xl animate-pulse" />
          <Search className="w-7 h-7 md:w-10 md:h-10 text-white relative z-10" />
        </motion.div>

        <motion.h2 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-3xl md:text-4xl font-display font-bold text-foreground mb-4"
        >
          איך אפשר לעזור לך היום?
        </motion.h2>
        
        <motion.p 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="text-base md:text-lg text-muted-foreground mb-8 md:mb-12 max-w-lg"
        >
          אני סוכן בינה מלאכותית המחובר לאינטרנט. שאל אותי כל שאלה ואחפש עבורך את התשובה העדכנית ביותר.
        </motion.p>

        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full mb-8 md:mb-12"
        >
          {features.map((feat, i) => (
            <div key={i} className="bg-card border border-border/50 rounded-2xl p-5 text-start shadow-sm hover:border-primary/30 transition-colors">
              <feat.icon className="w-6 h-6 text-primary mb-3" />
              <h3 className="font-medium text-foreground mb-1">{feat.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{feat.desc}</p>
            </div>
          ))}
        </motion.div>

        <motion.button
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          onClick={startChat}
          disabled={createMutation.isPending}
          className="group relative inline-flex items-center gap-3 px-8 py-4 bg-primary text-primary-foreground font-semibold rounded-2xl overflow-hidden hover:scale-105 active:scale-95 transition-all shadow-xl shadow-primary/25 disabled:opacity-50"
        >
          <span className="relative z-10">{createMutation.isPending ? "מכין סביבה..." : "התחל חיפוש חדש"}</span>
          <ArrowLeft className="w-5 h-5 relative z-10 group-hover:-translate-x-1 transition-transform" />
          <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[100%] group-hover:translate-x-[-100%] transition-transform duration-1000" />
        </motion.button>
      </div>
    </div>
  );
}
