"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, ChevronDown, Circle, FileText, HelpCircle, Lock, PanelRightClose, PanelRightOpen, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn, formatTimestamp } from "@/lib/utils";
import type { CourseOutline } from "@/server/services/progress";

type Props = {
  course: { slug: string; title: string };
  outline: CourseOutline;
  hasFullAccess: boolean;
  isEnrolled: boolean;
  children: React.ReactNode;
};

/** Split-screen classroom: content on the left, collapsible syllabus on the right. */
export function ClassroomShell({ course, outline, hasFullAccess, isEnrolled, children }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-slate-950 px-3 text-white sm:px-4">
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" asChild>
          <Link href={`/courses/${course.slug}`} aria-label="Back to course page">
            <ArrowLeft />
          </Link>
        </Button>
        <p className="min-w-0 flex-1 truncate font-medium">{course.title}</p>
        {isEnrolled && (
          <div className="hidden w-56 items-center gap-2 sm:flex" title={`${outline.completedItems} of ${outline.totalItems} items complete`}>
            <Progress value={outline.percent} className="h-2 bg-white/20" />
            <span className="text-sm tabular-nums">{outline.percent}%</span>
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={sidebarOpen ? "Hide course contents" : "Show course contents"}
          aria-expanded={sidebarOpen}
        >
          {sidebarOpen ? <PanelRightClose /> : <PanelRightOpen />}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
        <aside
          className={cn(
            "shrink-0 overflow-y-auto border-l bg-background transition-[width] duration-200",
            sidebarOpen ? "w-full max-w-[360px] max-lg:absolute max-lg:inset-y-14 max-lg:right-0 max-lg:z-30 max-lg:shadow-xl" : "w-0 border-l-0",
          )}
          aria-hidden={!sidebarOpen}
        >
          {sidebarOpen && <Syllabus course={course} outline={outline} hasFullAccess={hasFullAccess} isEnrolled={isEnrolled} />}
        </aside>
      </div>
    </div>
  );
}

function Syllabus({ course, outline, hasFullAccess, isEnrolled }: Omit<Props, "children">) {
  const params = useParams<{ lessonId?: string; quizId?: string }>();
  const activeModule = outline.modules.find(
    (m) => m.lessons.some((l) => l.id === params.lessonId) || m.quiz?.id === params.quizId,
  );
  const [open, setOpen] = useState<Set<string>>(() => new Set(activeModule ? [activeModule.id] : outline.modules[0] ? [outline.modules[0].id] : []));

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <nav aria-label="Course contents">
      <div className="border-b p-4">
        <h2 className="font-semibold">Course contents</h2>
        {isEnrolled && (
          <p className="mt-1 text-xs text-muted-foreground">
            {outline.completedItems} of {outline.totalItems} complete
          </p>
        )}
      </div>
      <ul>
        {outline.modules.map((m, i) => {
          const isOpen = open.has(m.id);
          const done = m.lessons.filter((l) => l.isCompleted).length;
          return (
            <li key={m.id} className="border-b">
              <button
                type="button"
                onClick={() => toggle(m.id)}
                aria-expanded={isOpen}
                className="flex w-full items-start gap-2 bg-muted/50 px-4 py-3 text-left hover:bg-muted"
              >
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">Module {i + 1}</p>
                  <p className="text-sm font-medium">{m.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {done}/{m.lessons.length} lessons {m.isLocked && "· Locked"}
                  </p>
                </div>
                {m.isLocked && <Lock className="mt-1 size-4 text-muted-foreground" />}
                <ChevronDown className={cn("mt-1 size-4 transition-transform", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <ul>
                  {m.lessons.map((l) => {
                    const accessible = !m.isLocked && (hasFullAccess || l.isFreePreview);
                    const active = l.id === params.lessonId;
                    const Icon = l.type === "VIDEO" || l.type === "YOUTUBE" ? PlayCircle : FileText;
                    const content = (
                      <>
                        {l.isCompleted ? (
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Completed" />
                        ) : accessible ? (
                          <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not completed" />
                        ) : (
                          <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Locked" />
                        )}
                        <span className="flex-1">
                          <span className="block">{l.title}</span>
                          <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <Icon className="size-3" />
                            {l.durationSeconds > 0 ? formatTimestamp(l.durationSeconds) : l.type === "VIDEO" || l.type === "YOUTUBE" ? "Video" : "Reading"}
                            {l.isFreePreview && !hasFullAccess && " · Preview"}
                          </span>
                        </span>
                      </>
                    );
                    return (
                      <li key={l.id}>
                        {accessible ? (
                          <Link
                            href={`/learn/${course.slug}/${l.id}`}
                            aria-current={active ? "page" : undefined}
                            className={cn("flex gap-3 px-4 py-2.5 text-sm hover:bg-accent", active && "bg-primary/10 font-medium")}
                          >
                            {content}
                          </Link>
                        ) : (
                          <div className="flex gap-3 px-4 py-2.5 text-sm opacity-60">{content}</div>
                        )}
                      </li>
                    );
                  })}
                  {m.quiz && (
                    <li>
                      {!m.isLocked && hasFullAccess ? (
                        <Link
                          href={`/learn/${course.slug}/quiz/${m.quiz.id}`}
                          aria-current={m.quiz.id === params.quizId ? "page" : undefined}
                          className={cn(
                            "flex gap-3 px-4 py-2.5 text-sm hover:bg-accent",
                            m.quiz.id === params.quizId && "bg-primary/10 font-medium",
                          )}
                        >
                          {m.quiz.passed ? (
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                          ) : (
                            <HelpCircle className="mt-0.5 size-4 shrink-0 text-primary" />
                          )}
                          <span className="flex-1">
                            <span className="block">{m.quiz.title}</span>
                            <span className="text-xs text-muted-foreground">
                              Quiz · {m.quiz.questionCount} questions {m.quiz.passed ? "· Passed" : ""}
                            </span>
                          </span>
                        </Link>
                      ) : (
                        <div className="flex gap-3 px-4 py-2.5 text-sm opacity-60">
                          <Lock className="mt-0.5 size-4 shrink-0" />
                          <span>{m.quiz.title}</span>
                        </div>
                      )}
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
