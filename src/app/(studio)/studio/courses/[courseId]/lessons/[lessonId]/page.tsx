import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getLessonForEditing } from "@/server/queries/studio";
import { LessonEditor } from "@/components/studio/lesson-editor";

type Props = { params: Promise<{ courseId: string; lessonId: string }> };

export default async function LessonEditorPage({ params }: Props) {
  const { courseId, lessonId } = await params;
  const lesson = await getLessonForEditing(lessonId);
  if (!lesson || lesson.module.courseId !== courseId) notFound();

  return (
    <div className="space-y-6">
      <Link href={`/studio/courses/${courseId}/curriculum`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {lesson.module.title}
      </Link>
      <LessonEditor
        key={lesson.updatedAt.toISOString() + (lesson.video?.status ?? "")}
        lesson={{
          id: lesson.id,
          title: lesson.title,
          description: lesson.description ?? "",
          type: lesson.type,
          content: lesson.content ?? "",
          youtubeUrl: lesson.youtubeVideoId ? `https://youtu.be/${lesson.youtubeVideoId}` : "",
          readingMinutes: Math.round(lesson.durationSeconds / 60),
          isFreePreview: lesson.isFreePreview,
          isPublished: lesson.isPublished,
        }}
        video={lesson.video ? { status: lesson.video.status, playbackId: lesson.video.muxPlaybackId, durationSeconds: lesson.video.durationSeconds } : null}
        attachments={lesson.attachments.map((a) => ({ id: a.id, name: a.name, url: a.url, sizeBytes: a.sizeBytes }))}
      />
    </div>
  );
}
