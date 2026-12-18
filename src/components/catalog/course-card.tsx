import Link from "next/link";
import { Clock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StarRating } from "@/components/shared/star-rating";
import { CourseThumbnail } from "./course-thumbnail";
import { LEVEL_LABELS } from "@/config/site";
import { formatCount, formatDuration, formatPrice } from "@/lib/utils";
import type { CourseCardData } from "@/server/queries/courses";

export function CourseCard({ course }: { course: CourseCardData }) {
  const rating = Number(course.avgRating);

  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CourseThumbnail title={course.title} imageUrl={course.imageUrl} />
      <div className="flex flex-1 flex-col gap-2 p-4">
        {course.category && <p className="text-xs font-medium text-primary">{course.category.name}</p>}
        <h3 className="line-clamp-2 font-semibold leading-snug group-hover:text-primary">{course.title}</h3>
        {course.instructor.name && <p className="text-sm text-muted-foreground">{course.instructor.name}</p>}

        <div className="flex items-center gap-1.5 text-sm">
          {course.ratingCount > 0 ? (
            <>
              <span className="font-semibold">{rating.toFixed(1)}</span>
              <StarRating value={rating} />
              <span className="text-muted-foreground">({formatCount(course.ratingCount)})</span>
            </>
          ) : (
            <span className="text-muted-foreground">New course</span>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-muted-foreground">
          <Badge variant="secondary">{LEVEL_LABELS[course.level]}</Badge>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" /> {formatDuration(course.durationSeconds)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" /> {formatCount(course.enrollmentCount)}
          </span>
          <span className="ml-auto text-sm font-semibold text-foreground">{formatPrice(course.price, course.currency)}</span>
        </div>
      </div>
    </Link>
  );
}
