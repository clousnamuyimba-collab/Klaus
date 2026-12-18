"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Loader2, Send, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteCourse, submitCourseForReview, unpublishCourse } from "@/server/actions/studio";

type Props = { courseId: string; slug: string; status: "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "ARCHIVED"; isAdmin: boolean };

export function PublishControls({ courseId, slug, status, isAdmin }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, success: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.message ?? "Something went wrong.");
      toast.success(success);
      router.refresh();
    });

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" asChild>
        <Link href={`/learn/${slug}`} target="_blank">
          <Eye /> Preview
        </Link>
      </Button>
      {(status === "DRAFT" || status === "ARCHIVED") && (
        <Button
          disabled={isPending}
          onClick={() =>
            run(() => submitCourseForReview(courseId), isAdmin ? "Course published" : "Submitted for review. An admin will publish it soon.")
          }
        >
          {isPending ? <Loader2 className="animate-spin" /> : <Send />} {isAdmin ? "Publish" : "Submit for review"}
        </Button>
      )}
      {(status === "PUBLISHED" || status === "IN_REVIEW") && (
        <Button variant="outline" disabled={isPending} onClick={() => run(() => unpublishCourse(courseId), "Moved back to draft")}>
          <Undo2 /> {status === "IN_REVIEW" ? "Withdraw" : "Unpublish"}
        </Button>
      )}
      {status === "DRAFT" && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Delete course"
          disabled={isPending}
          onClick={() => {
            if (!confirm("Delete this course permanently? This can't be undone.")) return;
            run(() => deleteCourse(courseId), "Course deleted");
          }}
        >
          <Trash2 className="text-destructive" />
        </Button>
      )}
    </div>
  );
}
