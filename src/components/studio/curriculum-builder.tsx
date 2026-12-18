"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FileText, GripVertical, HelpCircle, MonitorPlay, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn, formatTimestamp } from "@/lib/utils";
import {
  createLesson,
  createModule,
  deleteLesson,
  deleteModule,
  reorderLessons,
  reorderModules,
  updateLesson,
  updateModule,
} from "@/server/actions/studio";

export type BuilderLesson = {
  id: string;
  title: string;
  type: "VIDEO" | "ARTICLE" | "RESOURCE" | "YOUTUBE";
  hasYouTube: boolean;
  isPublished: boolean;
  isFreePreview: boolean;
  durationSeconds: number;
  videoStatus: "WAITING_UPLOAD" | "PROCESSING" | "READY" | "ERRORED" | null;
};
export type BuilderModule = {
  id: string;
  title: string;
  isPublished: boolean;
  quiz: { isPublished: boolean; questionCount: number } | null;
  lessons: BuilderLesson[];
};

type Result = { ok: boolean; message?: string };

function useSaver() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const save = (fn: () => Promise<Result>, success?: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.message ?? "Could not save.");
      else if (success) toast.success(success);
      router.refresh();
    });
  return { save, isPending };
}

function useDndSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

export function CurriculumBuilder({ courseId, initialModules }: { courseId: string; initialModules: BuilderModule[] }) {
  const [modules, setModules] = useState(initialModules);
  const [newModule, setNewModule] = useState("");
  const { save, isPending } = useSaver();
  const sensors = useDndSensors();

  const onModuleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = modules.findIndex((m) => m.id === active.id);
    const to = modules.findIndex((m) => m.id === over.id);
    const next = arrayMove(modules, from, to);
    setModules(next);
    save(() => reorderModules(courseId, next.map((m) => m.id)));
  };

  const setLessons = (moduleId: string, lessons: BuilderLesson[]) =>
    setModules((ms) => ms.map((m) => (m.id === moduleId ? { ...m, lessons } : m)));

  const moveLesson = (lessonId: string, fromId: string, toId: string) => {
    const from = modules.find((m) => m.id === fromId)!;
    const to = modules.find((m) => m.id === toId)!;
    const lesson = from.lessons.find((l) => l.id === lessonId)!;
    const fromLessons = from.lessons.filter((l) => l.id !== lessonId);
    const toLessons = [...to.lessons, lesson];
    setModules((ms) => ms.map((m) => (m.id === fromId ? { ...m, lessons: fromLessons } : m.id === toId ? { ...m, lessons: toLessons } : m)));
    save(
      () =>
        reorderLessons(courseId, [
          { moduleId: fromId, lessonIds: fromLessons.map((l) => l.id) },
          { moduleId: toId, lessonIds: toLessons.map((l) => l.id) },
        ]),
      `Moved to “${to.title}”`,
    );
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Drag modules and lessons by their handles to reorder them (or focus a handle and use the arrow keys). Only published modules and
        lessons are visible to learners. A module&apos;s quiz must be passed (80% by default) before the next module unlocks.
      </p>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onModuleDragEnd}>
        <SortableContext items={modules.map((m) => m.id)} strategy={verticalListSortingStrategy}>
          <ol className="space-y-4">
            {modules.map((m, i) => (
              <SortableModule
                key={m.id}
                courseId={courseId}
                index={i}
                module={m}
                allModules={modules}
                onLessonsChange={(lessons) => setLessons(m.id, lessons)}
                onMoveLesson={moveLesson}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      <form
        className="flex gap-2 rounded-xl border border-dashed p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newModule.trim()) return;
          save(() => createModule(courseId, newModule), "Module added");
          setNewModule("");
        }}
      >
        <Input value={newModule} onChange={(e) => setNewModule(e.target.value)} placeholder="New module title" aria-label="New module title" />
        <Button type="submit" disabled={isPending || !newModule.trim()}>
          <Plus /> Add module
        </Button>
      </form>
    </div>
  );
}

function SortableModule({
  courseId,
  index,
  module: m,
  allModules,
  onLessonsChange,
  onMoveLesson,
}: {
  courseId: string;
  index: number;
  module: BuilderModule;
  allModules: BuilderModule[];
  onLessonsChange: (lessons: BuilderLesson[]) => void;
  onMoveLesson: (lessonId: string, fromId: string, toId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: m.id });
  const { save, isPending } = useSaver();
  const sensors = useDndSensors();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(m.title);
  const [newLesson, setNewLesson] = useState("");

  const onLessonDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const next = arrayMove(
      m.lessons,
      m.lessons.findIndex((l) => l.id === active.id),
      m.lessons.findIndex((l) => l.id === over.id),
    );
    onLessonsChange(next);
    save(() => reorderLessons(courseId, [{ moduleId: m.id, lessonIds: next.map((l) => l.id) }]));
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("rounded-xl border bg-card", isDragging && "z-10 opacity-80 shadow-lg")}
    >
      <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2.5">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="cursor-grab rounded p-1 text-muted-foreground hover:bg-accent active:cursor-grabbing"
          aria-label={`Reorder module ${m.title}`}
        >
          <GripVertical className="size-4" />
        </button>
        <span className="text-xs font-medium text-muted-foreground">Module {index + 1}</span>
        {editing ? (
          <form
            className="flex flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save(() => updateModule(m.id, { title }));
              setEditing(false);
            }}
          >
            <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus className="h-8" aria-label="Module title" />
            <Button size="sm" type="submit">
              Save
            </Button>
          </form>
        ) : (
          <>
            <span className="flex-1 truncate font-medium">{m.title}</span>
            <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(true)} aria-label="Rename module">
              <Pencil className="size-3.5" />
            </Button>
          </>
        )}
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={m.isPublished} disabled={isPending} onCheckedChange={(v) => save(() => updateModule(m.id, { isPublished: v }))} />
          {m.isPublished ? "Published" : "Draft"}
        </label>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Delete module"
          onClick={() => {
            if (confirm(`Delete “${m.title}” and all its lessons?`)) save(() => deleteModule(m.id), "Module deleted");
          }}
        >
          <Trash2 className="size-3.5 text-destructive" />
        </Button>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onLessonDragEnd}>
        <SortableContext items={m.lessons.map((l) => l.id)} strategy={verticalListSortingStrategy}>
          <ul className="divide-y">
            {m.lessons.map((l) => (
              <SortableLesson key={l.id} courseId={courseId} lesson={l} moduleId={m.id} allModules={allModules} onMove={onMoveLesson} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      <div className="flex items-center gap-3 border-t px-3 py-2.5">
        <HelpCircle className="size-4 text-muted-foreground" />
        <span className="flex-1 text-sm">
          {m.quiz ? (
            <>
              Module quiz · {m.quiz.questionCount} questions{" "}
              <Badge variant={m.quiz.isPublished ? "success" : "secondary"}>{m.quiz.isPublished ? "Published" : "Draft"}</Badge>
            </>
          ) : (
            <span className="text-muted-foreground">No quiz for this module</span>
          )}
        </span>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/studio/courses/${courseId}/modules/${m.id}/quiz`}>{m.quiz ? "Edit quiz" : "Add quiz"}</Link>
        </Button>
      </div>

      <form
        className="flex gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newLesson.trim()) return;
          save(() => createLesson(m.id, newLesson), "Lesson added");
          setNewLesson("");
        }}
      >
        <Input value={newLesson} onChange={(e) => setNewLesson(e.target.value)} placeholder="New lesson title" className="h-8" aria-label="New lesson title" />
        <Button size="sm" variant="secondary" type="submit" disabled={isPending || !newLesson.trim()}>
          <Plus /> Add lesson
        </Button>
      </form>
    </li>
  );
}

function SortableLesson({
  courseId,
  lesson: l,
  moduleId,
  allModules,
  onMove,
}: {
  courseId: string;
  lesson: BuilderLesson;
  moduleId: string;
  allModules: BuilderModule[];
  onMove: (lessonId: string, fromId: string, toId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: l.id });
  const { save, isPending } = useSaver();
  const Icon = l.type === "VIDEO" ? PlayCircle : l.type === "YOUTUBE" ? MonitorPlay : FileText;

  const videoBadge =
    l.type === "YOUTUBE" ? (l.hasYouTube ? <Badge variant="outline">YouTube</Badge> : <Badge variant="outline">No link</Badge>) :
    l.type !== "VIDEO" ? null : l.videoStatus === "READY" ? null : l.videoStatus === "PROCESSING" || l.videoStatus === "WAITING_UPLOAD" ? (
      <Badge variant="warning">Processing</Badge>
    ) : l.videoStatus === "ERRORED" ? (
      <Badge variant="destructive">Video failed</Badge>
    ) : (
      <Badge variant="outline">No video</Badge>
    );

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex items-center gap-2 bg-card px-3 py-2", isDragging && "relative z-10 shadow-md")}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className="cursor-grab rounded p-1 text-muted-foreground hover:bg-accent active:cursor-grabbing"
        aria-label={`Reorder lesson ${l.title}`}
      >
        <GripVertical className="size-4" />
      </button>
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <Link href={`/studio/courses/${courseId}/lessons/${l.id}`} className="min-w-0 flex-1 truncate text-sm hover:text-primary hover:underline">
        {l.title}
      </Link>
      {l.isFreePreview && <Badge variant="outline">Preview</Badge>}
      {videoBadge}
      {l.durationSeconds > 0 && <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">{formatTimestamp(l.durationSeconds)}</span>}
      {allModules.length > 1 && (
        <select
          className="hidden h-7 rounded-md border bg-transparent px-1 text-xs text-muted-foreground md:block"
          value=""
          aria-label="Move lesson to another module"
          onChange={(e) => e.target.value && onMove(l.id, moduleId, e.target.value)}
        >
          <option value="">Move to…</option>
          {allModules
            .filter((x) => x.id !== moduleId)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
        </select>
      )}
      <Switch
        checked={l.isPublished}
        disabled={isPending}
        aria-label={l.isPublished ? "Unpublish lesson" : "Publish lesson"}
        onCheckedChange={(v) => save(() => updateLesson(l.id, { isPublished: v }))}
      />
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label="Delete lesson"
        onClick={() => {
          if (confirm(`Delete “${l.title}”?`)) save(() => deleteLesson(l.id), "Lesson deleted");
        }}
      >
        <Trash2 className="size-3.5 text-destructive" />
      </Button>
    </li>
  );
}
