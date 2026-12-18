"use client";

import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AiChat } from "./ai-chat";

export function AskAiButton({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" className="border-primary/40 text-primary">
          <Sparkles /> Ask AI about this lesson
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[440px] gap-0 p-0">
        <SheetTitle className="border-b p-4 pr-10">AI tutor · {lessonTitle}</SheetTitle>
        <AiChat
          lessonId={lessonId}
          className="h-[calc(100dvh-57px)]"
          suggestions={["Summarise this lesson", "Explain it more simply", "Give me 3 practice questions", "Give me a real-life example"]}
        />
      </SheetContent>
    </Sheet>
  );
}
