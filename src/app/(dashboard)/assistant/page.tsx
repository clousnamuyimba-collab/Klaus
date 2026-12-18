import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { AiChat } from "@/components/ai/ai-chat";
import { isAiEnabled } from "@/lib/ai";

export const metadata: Metadata = { title: "AI assistant" };

export default function AssistantPage() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-10rem)] max-w-3xl flex-col rounded-xl border">
      <div className="flex items-center gap-2 border-b p-4">
        <Sparkles className="size-5 text-primary" />
        <h1 className="font-semibold">AI assistant</h1>
      </div>
      {isAiEnabled() ? (
        <AiChat
          className="flex-1"
          suggestions={["Make me a 2-week study plan", "Explain photosynthesis simply", "Quiz me on fractions", "Help me write a lesson outline"]}
        />
      ) : (
        <p className="p-6 text-muted-foreground">The AI assistant will appear here once the site owner adds an Anthropic API key.</p>
      )}
    </div>
  );
}
