"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { submitReview } from "@/server/actions/community";

export function ReviewForm({ courseId, initial }: { courseId: string; initial?: { rating: number; comment: string | null } }) {
  const router = useRouter();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3 rounded-xl border p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) return void toast.error("Choose a star rating.");
        startTransition(async () => {
          const res = await submitReview({ courseId, rating, comment });
          if (!res.ok) return void toast.error(res.message);
          toast.success("Thanks for your review!");
          router.refresh();
        });
      }}
    >
      <p className="font-medium">{initial ? "Update your review" : "Rate this course"}</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => setRating(n)}
            onMouseEnter={() => setHover(n)}
          >
            <Star className={cn("size-7 text-warning", (hover || rating) >= n && "fill-warning")} />
          </button>
        ))}
      </div>
      <Textarea rows={3} maxLength={2000} placeholder="What did you think? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Review" />
      <Button type="submit" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" />} {initial ? "Update review" : "Submit review"}
      </Button>
    </form>
  );
}
