import type { Metadata } from "next";
import { db } from "@/lib/db";
import { StarRating } from "@/components/shared/star-rating";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/admin/action-button";
import { setReviewHidden } from "@/server/actions/admin";

export const metadata: Metadata = { title: "Reviews · Admin" };

export default async function AdminReviewsPage() {
  const reviews = await db.review.findMany({
    where: { comment: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, rating: true, comment: true, isHidden: true, createdAt: true, user: { select: { email: true } }, course: { select: { title: true } } },
  });
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Reviews</h1>
      <ul className="divide-y rounded-xl border">
        {reviews.map((r) => (
          <li key={r.id} className="flex gap-4 p-4">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <StarRating value={r.rating} />
                <span className="font-medium">{r.course.title}</span>
                <span className="text-muted-foreground">· {r.user.email}</span>
                {r.isHidden && <Badge variant="secondary">Hidden</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">{r.comment}</p>
            </div>
            <ActionButton action={setReviewHidden.bind(null, r.id, !r.isHidden)} label={r.isHidden ? "Show" : "Hide"} variant="ghost" success={r.isHidden ? "Review visible" : "Review hidden"} />
          </li>
        ))}
      </ul>
    </div>
  );
}
