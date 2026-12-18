import { notFound } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { getCategories, getCourseForEditing } from "@/server/queries/studio";
import { publishChecklist } from "@/lib/validations/studio";
import { toMajorUnits } from "@/lib/utils";
import { CourseDetailsForm } from "@/components/studio/course-details-form";
import { CourseMediaCard } from "@/components/studio/course-media-card";

export default async function CourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const [course, categories] = await Promise.all([getCourseForEditing(courseId), getCategories()]);
  if (!course) notFound();

  const checklist = publishChecklist({
    ...course,
    modules: course.modules.map((m) => ({
      isPublished: m.isPublished,
      lessons: m.lessons.map((l) => ({
        isPublished: l.isPublished,
        type: l.type,
        videoReady: l.type === "YOUTUBE" ? !!l.youtubeVideoId : l.video?.status === "READY",
      })),
    })),
  });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <CourseDetailsForm
        courseId={course.id}
        categories={categories}
        initial={{
          title: course.title,
          subtitle: course.subtitle ?? "",
          description: course.description ?? "",
          categoryId: course.categoryId,
          level: course.level,
          language: course.language,
          price: toMajorUnits(course.price, course.currency),
          currency: course.currency as "USD",
          includedInSubscription: course.includedInSubscription,
          learningOutcomes: course.learningOutcomes,
          requirements: course.requirements,
        }}
      />
      <div className="space-y-6">
        <section className="rounded-xl border p-5">
          <h2 className="mb-3 font-semibold">Ready to publish?</h2>
          <ul className="space-y-2 text-sm">
            {checklist.map((c) => (
              <li key={c.label} className="flex gap-2">
                {c.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                <span className={c.done ? "text-muted-foreground line-through" : ""}>{c.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <CourseMediaCard courseId={course.id} title={course.title} imageUrl={course.imageUrl} syllabusPdfUrl={course.syllabusPdfUrl} />
      </div>
    </div>
  );
}
