"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { markQuestion, suggestEssayMark } from "@/server/actions/exams";

type Props = { attemptId: string; questionId: string; max: number; initialPoints: number | null; initialFeedback: string; aiEnabled: boolean };

export function EssayMarker({ attemptId, questionId, max, initialPoints, initialFeedback, aiEnabled }: Props) {
  const router = useRouter();
  const [points, setPoints] = useState(initialPoints === null ? "" : String(initialPoints));
  const [feedback, setFeedback] = useState(initialFeedback);
  const [isPending, startTransition] = useTransition();
  const [suggesting, startSuggest] = useTransition();

  return (
    <div className="space-y-2 rounded-lg bg-primary/5 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          Mark <Input type="number" min={0} max={max} step={0.5} value={points} onChange={(e) => setPoints(e.target.value)} className="h-8 w-20" /> / {max}
        </label>
        {aiEnabled && (
          <Button
            variant="ghost"
            size="sm"
            disabled={suggesting}
            onClick={() =>
              startSuggest(async () => {
                const res = await suggestEssayMark(attemptId, questionId);
                if (!res.ok) return void toast.error(res.message);
                setPoints(String(res.data.points));
                setFeedback(res.data.feedback);
                toast.message("AI suggestion filled in — check it before saving.");
              })
            }
          >
            {suggesting ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest with AI
          </Button>
        )}
      </div>
      <Textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Feedback for the student (optional)" aria-label="Feedback" />
      <Button
        size="sm"
        disabled={isPending || points === ""}
        onClick={() =>
          startTransition(async () => {
            const res = await markQuestion(attemptId, questionId, Number(points), feedback);
            if (!res.ok) return void toast.error(res.message);
            toast.success("Mark saved");
            router.refresh();
          })
        }
      >
        {isPending && <Loader2 className="animate-spin" />} Save mark
      </Button>
    </div>
  );
}
