"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function MarkCompleteButton({ lessonId, isCompleted }: { lessonId: string; isCompleted: boolean }) {
  const router = useRouter();
  const [done, setDone] = useState(isCompleted);
  const [isPending, startTransition] = useTransition();

  if (done) {
    return (
      <Button variant="outline" disabled>
        <CheckCircle2 className="text-success" /> Completed
      </Button>
    );
  }

  return (
    <Button
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const res = await fetch("/api/progress", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lessonId, markComplete: true }),
          });
          if (!res.ok) {
            const { error } = (await res.json().catch(() => ({}))) as { error?: string };
            toast.error(error ?? "Could not save your progress.");
            return;
          }
          const data = (await res.json()) as { courseCompleted: boolean; certificateCode: string | null };
          setDone(true);
          toast.success(data.courseCompleted ? "Course complete! Your certificate is ready." : "Lesson complete");
          router.refresh();
        })
      }
    >
      {isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Mark as complete
    </Button>
  );
}
