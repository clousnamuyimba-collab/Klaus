import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { ChevronLeft, ChevronRight, FileDown, Loader2, Lock, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VideoPlayer } from "@/components/player/video-player";
import { YouTubePlayer } from "@/components/player/youtube-player";
import { AskAiButton } from "@/components/ai/ask-ai-button";
import { isAiEnabled } from "@/lib/ai";
import { MarkCompleteButton } from "@/components/player/mark-complete-button";
import { getLearnContext, getLessonForPlayer } from "@/server/queries/learn";
import { flattenLessons, getCourseOutline } from "@/server/services/progress";
import { getPlaybackTokens } from "@/lib/mux";
import { formatPrice } from "@/lib/utils";

type Props = { params: Promise<{ courseSlug: string; lessonId: string }> };

export default async function LessonPage({ params }: Props) {
  const { courseSlug, lessonId } = await params;
  const ctx = await getLearnContext(courseSlug);
  if (!ctx) notFound();

  const [lesson, outline] = await Promise.all([
    getLessonForPlayer(lessonId, ctx.course.id),
    getCourseOutline(ctx.course.id, ctx.user.id),
  ]);
  if (!lesson) notFound();

  const all = flattenLessons(outline);
  const index = all.findIndex((l) => l.id === lesson.id);
  const current = all[index];
  const prev = index > 0 ? all[index - 1] : undefined;
  const next = all[index + 1];
  const currentModule = outline.modules.find((m) => m.id === lesson.moduleId);
  const quizAfter = currentModule?.quiz && currentModule.lessons.at(-1)?.id === lesson.id ? currentModule.quiz : null;

  // ── Access gates ────────────────────────────────────────────────────────
  if (current?.isLocked && !ctx.canManage) {
    return (
      <Gate icon={<Lock className="size-10" />} title="This module is locked">
        Pass the previous module&apos;s quiz with at least 80% to unlock it.
      </Gate>
    );
  }
  if (!ctx.hasFullAccess && !lesson.isFreePreview) {
    return <Paywall courseSlug={courseSlug} courseId={ctx.course.id} />;
  }

  const trackProgress = ctx.isEnrolled;
  const playbackId = lesson.video?.status === "READY" ? lesson.video.muxPlaybackId : null;
  const tokens = playbackId ? await getPlaybackTokens(playbackId) : undefined;

  return (
    <div className="mx-auto max-w-5xl">
      {lesson.type === "YOUTUBE" && lesson.youtubeVideoId && (
        <YouTubePlayer
          key={lesson.id}
          lessonId={lesson.id}
          videoId={lesson.youtubeVideoId}
          startTime={current?.isCompleted ? 0 : (current?.lastPositionSeconds ?? 0)}
          trackProgress={trackProgress}
        />
      )}
      {lesson.type === "VIDEO" && (
        <div className="bg-black">
          {playbackId ? (
            <VideoPlayer
              key={lesson.id}
              lessonId={lesson.id}
              playbackId={playbackId}
              tokens={tokens}
              title={lesson.title}
              startTime={current?.isCompleted ? 0 : (current?.lastPositionSeconds ?? 0)}
              trackProgress={trackProgress}
              viewerId={ctx.user.id}
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 text-white/80">
              {lesson.video && lesson.video.status !== "ERRORED" ? (
                <>
                  <Loader2 className="size-8 animate-spin" />
                  <p>This video is still processing. Check back in a few minutes.</p>
                </>
              ) : (
                <>
                  <VideoOff className="size-8" />
                  <p>The video for this lesson isn&apos;t available yet.</p>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{currentModule?.title}</p>
            <h1 className="text-2xl font-semibold">{lesson.title}</h1>
          </div>
          {trackProgress && (lesson.type === "VIDEO" || lesson.type === "YOUTUBE") && current?.isCompleted && (
            <span className="text-sm font-medium text-success">✓ Completed</span>
          )}
          {trackProgress && lesson.type !== "VIDEO" && lesson.type !== "YOUTUBE" && (
            <MarkCompleteButton key={lesson.id} lessonId={lesson.id} isCompleted={current?.isCompleted ?? false} />
          )}
        </div>

        {trackProgress && (lesson.type === "VIDEO" || lesson.type === "YOUTUBE") && !current?.isCompleted && (playbackId || lesson.youtubeVideoId) && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Watch at least 90% of the video to complete this lesson. Skipping ahead doesn&apos;t count.
          </p>
        )}

        {lesson.description && <p className="whitespace-pre-line text-muted-foreground">{lesson.description}</p>}

        {isAiEnabled() && <AskAiButton lessonId={lesson.id} lessonTitle={lesson.title} />}

        {lesson.content && (
          <article className="prose-lesson max-w-none space-y-4 leading-7 [&_a]:text-primary [&_a]:underline [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-4 [&_ul]:list-disc">
            <Markdown>{lesson.content}</Markdown>
          </article>
        )}

        {lesson.attachments.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">Resources</h2>
            <ul className="space-y-1">
              {lesson.attachments.map((a) => (
                <li key={a.id}>
                  <a href={a.url} download className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
                    <FileDown className="size-4" /> {a.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="flex items-center justify-between gap-3 border-t pt-6" aria-label="Lesson navigation">
          {prev && !prev.isLocked ? (
            <Button variant="outline" asChild>
              <Link href={`/learn/${courseSlug}/${prev.id}`}>
                <ChevronLeft /> Previous
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {quizAfter && ctx.hasFullAccess ? (
            <Button asChild>
              <Link href={`/learn/${courseSlug}/quiz/${quizAfter.id}`}>
                Take the module quiz <ChevronRight />
              </Link>
            </Button>
          ) : next && !next.isLocked ? (
            <Button asChild>
              <Link href={`/learn/${courseSlug}/${next.id}`}>
                Next lesson <ChevronRight />
              </Link>
            </Button>
          ) : null}
        </nav>
      </div>
    </div>
  );
}

function Gate({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
      {icon}
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>
      <div className="max-w-md">{children}</div>
    </div>
  );
}

async function Paywall({ courseSlug, courseId }: { courseSlug: string; courseId: string }) {
  const { db } = await import("@/lib/db");
  const course = await db.course.findUnique({ where: { id: courseId }, select: { price: true, currency: true } });
  return (
    <Gate icon={<Lock className="size-10" />} title="Enroll to unlock this lesson">
      <p className="mb-4">You&apos;re previewing this course. Enroll to get every lesson, the quizzes and a certificate.</p>
      <Button asChild>
        <Link href={`/courses/${courseSlug}`}>
          Enroll{course && course.price > 0 ? ` · ${formatPrice(course.price, course.currency)}` : " for free"}
        </Link>
      </Button>
    </Gate>
  );
}
