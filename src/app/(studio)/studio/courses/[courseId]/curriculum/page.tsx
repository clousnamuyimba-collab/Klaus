import { notFound } from "next/navigation";
import { getCourseForEditing } from "@/server/queries/studio";
import { CurriculumBuilder, type BuilderModule } from "@/components/studio/curriculum-builder";

export default async function CurriculumPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const course = await getCourseForEditing(courseId);
  if (!course) notFound();

  const modules: BuilderModule[] = course.modules.map((m) => ({
    id: m.id,
    title: m.title,
    isPublished: m.isPublished,
    quiz: m.quiz ? { isPublished: m.quiz.isPublished, questionCount: m.quiz._count.questions } : null,
    lessons: m.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      type: l.type,
      isPublished: l.isPublished,
      isFreePreview: l.isFreePreview,
      durationSeconds: l.durationSeconds,
      videoStatus: l.video?.status ?? null,
      hasYouTube: !!l.youtubeVideoId,
    })),
  }));

  // Re-mount the builder whenever the server data changes, so local drag state never goes stale.
  return <CurriculumBuilder key={JSON.stringify(modules)} courseId={course.id} initialModules={modules} />;
}
