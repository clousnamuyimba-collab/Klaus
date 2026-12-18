import { notFound, redirect } from "next/navigation";
import { getLearnContext } from "@/server/queries/learn";
import { flattenLessons, getCourseOutline } from "@/server/services/progress";

/** /learn/[courseSlug] → resume the last lesson, else the first unfinished one. */
export default async function CourseEntryPage({ params }: { params: Promise<{ courseSlug: string }> }) {
  const { courseSlug } = await params;
  const ctx = await getLearnContext(courseSlug);
  if (!ctx) notFound();

  const outline = await getCourseOutline(ctx.course.id, ctx.user.id);
  const lessons = flattenLessons(outline).filter((l) => !l.isLocked);
  if (lessons.length === 0) notFound();

  const resume = lessons.find((l) => l.id === ctx.enrollment?.lastLessonId);
  const next = resume ?? lessons.find((l) => !l.isCompleted) ?? lessons[0]!;

  // A finished module whose quiz is still pending comes before the next lesson.
  const pendingQuiz = outline.modules.find((m) => !m.isLocked && m.quiz && !m.quiz.passed && m.lessons.every((l) => l.isCompleted));
  if (!resume && pendingQuiz?.quiz) redirect(`/learn/${courseSlug}/quiz/${pendingQuiz.quiz.id}`);

  redirect(`/learn/${courseSlug}/${next.id}`);
}
