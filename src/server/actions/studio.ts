"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertCanManageCourse, assertRole } from "@/lib/auth/rbac";
import { slugify, toMinorUnits } from "@/lib/utils";
import { courseDetailsSchema, lessonSchema, moduleSchema, publishChecklist, quizSchema } from "@/lib/validations/studio";
import { getMux, isSignedPlaybackEnabled } from "@/lib/mux";
import { recomputeCourseContentStats } from "@/server/services/course-stats";
import { parseYouTubeId } from "@/lib/youtube";
import { runAction, UserFacingError } from "./result";

const id = z.cuid();

function revalidateCourse(courseId: string) {
  revalidatePath(`/studio/courses/${courseId}`, "layout");
  revalidatePath("/courses", "layout");
}

async function uniqueSlug(title: string, excludeId?: string) {
  const base = slugify(title) || "course";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const clash = await db.course.findUnique({ where: { slug }, select: { id: true } });
    if (!clash || clash.id === excludeId) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function courseIdForModule(moduleId: string) {
  const m = await db.module.findUnique({ where: { id: id.parse(moduleId) }, select: { courseId: true } });
  if (!m) throw new UserFacingError("Module not found.");
  return m.courseId;
}

async function courseIdForLesson(lessonId: string) {
  const l = await db.lesson.findUnique({ where: { id: id.parse(lessonId) }, select: { module: { select: { courseId: true } } } });
  if (!l) throw new UserFacingError("Lesson not found.");
  return l.module.courseId;
}

// ── Courses ────────────────────────────────────────────────────────────────

export async function createCourse(formData: FormData) {
  const user = await assertRole("INSTRUCTOR");
  const title = z.string().trim().min(5).max(120).safeParse(formData.get("title"));
  if (!title.success) redirect("/studio/new?error=title");

  const course = await db.course.create({
    data: { title: title.data, slug: await uniqueSlug(title.data), instructorId: user.id },
  });
  redirect(`/studio/courses/${course.id}`);
}

export async function updateCourseDetails(courseId: string, input: unknown) {
  return runAction(async () => {
    await assertCanManageCourse(id.parse(courseId));
    const data = courseDetailsSchema.parse(input);
    const current = await db.course.findUniqueOrThrow({ where: { id: courseId }, select: { status: true, title: true } });

    await db.course.update({
      where: { id: courseId },
      data: {
        ...data,
        subtitle: data.subtitle || null,
        description: data.description || null,
        categoryId: data.categoryId ?? null,
        price: toMinorUnits(data.price, data.currency),
        // Keep published URLs stable; drafts follow their title.
        ...(current.status === "DRAFT" && current.title !== data.title ? { slug: await uniqueSlug(data.title, courseId) } : {}),
      },
    });
    revalidateCourse(courseId);
  });
}

async function checklistFor(courseId: string) {
  const course = await db.course.findUniqueOrThrow({
    where: { id: courseId },
    select: {
      title: true,
      subtitle: true,
      description: true,
      categoryId: true,
      modules: {
        select: {
          isPublished: true,
          lessons: { select: { isPublished: true, type: true, youtubeVideoId: true, video: { select: { status: true } } } },
        },
      },
    },
  });
  return publishChecklist({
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
}

/** Instructors submit for review; admins publish directly. */
export async function submitCourseForReview(courseId: string) {
  return runAction(async () => {
    const user = await assertCanManageCourse(id.parse(courseId));
    const missing = (await checklistFor(courseId)).filter((c) => !c.done);
    if (missing.length) throw new UserFacingError(`Not ready yet: ${missing[0]!.label.toLowerCase()}.`);

    const publishNow = user.role === "ADMIN";
    await db.course.update({
      where: { id: courseId },
      data: publishNow ? { status: "PUBLISHED", publishedAt: new Date() } : { status: "IN_REVIEW" },
    });
    await recomputeCourseContentStats(courseId);
    revalidateCourse(courseId);
    return { status: publishNow ? "PUBLISHED" : "IN_REVIEW" };
  });
}

export async function unpublishCourse(courseId: string) {
  return runAction(async () => {
    await assertCanManageCourse(id.parse(courseId));
    // Enrolled learners keep access; the course just leaves the catalog.
    await db.course.update({ where: { id: courseId }, data: { status: "DRAFT" } });
    revalidateCourse(courseId);
  });
}

export async function deleteCourse(courseId: string) {
  const result = await runAction(async () => {
    await assertCanManageCourse(id.parse(courseId));
    const course = await db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { _count: { select: { enrollments: true, payments: true, certificates: true } } },
    });
    if (course._count.enrollments || course._count.payments || course._count.certificates) {
      throw new UserFacingError("This course has learners, so it can't be deleted. Unpublish it instead.");
    }
    await db.course.delete({ where: { id: courseId } });
  });
  if (result.ok) redirect("/studio");
  return result;
}

// ── Modules ────────────────────────────────────────────────────────────────

export async function createModule(courseId: string, title: string) {
  return runAction(async () => {
    await assertCanManageCourse(id.parse(courseId));
    const data = moduleSchema.parse({ title });
    const last = await db.module.findFirst({ where: { courseId }, orderBy: { position: "desc" }, select: { position: true } });
    const created = await db.module.create({ data: { courseId, title: data.title, position: (last?.position ?? -1) + 1 } });
    revalidateCourse(courseId);
    return { id: created.id };
  });
}

export async function updateModule(moduleId: string, input: unknown) {
  return runAction(async () => {
    const courseId = await courseIdForModule(moduleId);
    await assertCanManageCourse(courseId);
    const data = moduleSchema.partial().parse(input);
    await db.module.update({ where: { id: moduleId }, data });
    await recomputeCourseContentStats(courseId);
    revalidateCourse(courseId);
  });
}

export async function deleteModule(moduleId: string) {
  return runAction(async () => {
    const courseId = await courseIdForModule(moduleId);
    await assertCanManageCourse(courseId);
    const progress = await db.lessonProgress.count({ where: { lesson: { moduleId } } });
    if (progress > 0) throw new UserFacingError("Learners have progress in this module. Unpublish it instead of deleting.");
    await db.module.delete({ where: { id: moduleId } });
    await recomputeCourseContentStats(courseId);
    revalidateCourse(courseId);
  });
}

export async function reorderModules(courseId: string, orderedIds: string[]) {
  return runAction(async () => {
    await assertCanManageCourse(id.parse(courseId));
    const ids = z.array(id).max(200).parse(orderedIds);
    const owned = await db.module.count({ where: { courseId, id: { in: ids } } });
    if (owned !== ids.length) throw new UserFacingError("Some modules don't belong to this course.");
    await db.$transaction(ids.map((mid, position) => db.module.update({ where: { id: mid }, data: { position } })));
    revalidateCourse(courseId);
  });
}

// ── Lessons ────────────────────────────────────────────────────────────────

export async function createLesson(moduleId: string, title: string) {
  return runAction(async () => {
    const courseId = await courseIdForModule(moduleId);
    await assertCanManageCourse(courseId);
    const t = z.string().trim().min(1).max(150).parse(title);
    const last = await db.lesson.findFirst({ where: { moduleId }, orderBy: { position: "desc" }, select: { position: true } });
    const lesson = await db.lesson.create({ data: { moduleId, title: t, position: (last?.position ?? -1) + 1 } });
    revalidateCourse(courseId);
    return { id: lesson.id };
  });
}

export async function updateLesson(lessonId: string, input: unknown) {
  return runAction(async () => {
    const courseId = await courseIdForLesson(lessonId);
    await assertCanManageCourse(courseId);
    const { readingMinutes, youtubeUrl, youtubeDurationSeconds, ...data } = lessonSchema.partial().parse(input);
    let youtube = {};
    if (data.type === "YOUTUBE") {
      const youtubeVideoId = parseYouTubeId(youtubeUrl);
      if (!youtubeVideoId) throw new UserFacingError("That doesn't look like a YouTube link. Paste the link from the Share button.");
      youtube = { youtubeVideoId, ...(youtubeDurationSeconds ? { durationSeconds: youtubeDurationSeconds } : {}) };
    }
    await db.lesson.update({
      where: { id: lessonId },
      data: {
        ...data,
        ...youtube,
        ...(data.content !== undefined ? { content: data.content || null } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(readingMinutes !== undefined && (data.type === "ARTICLE" || data.type === "RESOURCE") ? { durationSeconds: readingMinutes * 60 } : {}),
      },
    });
    await recomputeCourseContentStats(courseId);
    revalidateCourse(courseId);
  });
}

export async function deleteLesson(lessonId: string) {
  return runAction(async () => {
    const courseId = await courseIdForLesson(lessonId);
    await assertCanManageCourse(courseId);
    const lesson = await db.lesson.findUniqueOrThrow({
      where: { id: lessonId },
      select: { _count: { select: { progress: true } }, video: { select: { muxAssetId: true } } },
    });
    if (lesson._count.progress > 0) throw new UserFacingError("Learners have progress in this lesson. Unpublish it instead of deleting.");
    await db.lesson.delete({ where: { id: lessonId } });
    if (lesson.video?.muxAssetId) {
      await getMux().video.assets.delete(lesson.video.muxAssetId).catch((e) => console.error("Mux asset delete failed", e));
    }
    await recomputeCourseContentStats(courseId);
    revalidateCourse(courseId);
  });
}

/** Saves the lesson order of one or more modules. Also moves lessons between modules. */
export async function reorderLessons(courseId: string, layout: { moduleId: string; lessonIds: string[] }[]) {
  return runAction(async () => {
    await assertCanManageCourse(id.parse(courseId));
    const parsed = z.array(z.object({ moduleId: id, lessonIds: z.array(id).max(500) })).max(200).parse(layout);
    const moduleIds = parsed.map((m) => m.moduleId);
    const lessonIds = parsed.flatMap((m) => m.lessonIds);
    const [ownedModules, ownedLessons] = await Promise.all([
      db.module.count({ where: { courseId, id: { in: moduleIds } } }),
      db.lesson.count({ where: { id: { in: lessonIds }, module: { courseId } } }),
    ]);
    if (ownedModules !== moduleIds.length || ownedLessons !== lessonIds.length) {
      throw new UserFacingError("Some lessons don't belong to this course.");
    }
    await db.$transaction(
      parsed.flatMap((m) =>
        m.lessonIds.map((lid, position) => db.lesson.update({ where: { id: lid }, data: { moduleId: m.moduleId, position } })),
      ),
    );
    revalidateCourse(courseId);
  });
}

/** Creates a Mux direct-upload URL; the browser uploads the file straight to Mux. */
export async function createVideoUpload(lessonId: string) {
  return runAction(async () => {
    const courseId = await courseIdForLesson(lessonId);
    await assertCanManageCourse(courseId);

    const upload = await getMux().video.uploads.create({
      cors_origin: process.env.NEXT_PUBLIC_APP_URL ?? "*",
      new_asset_settings: {
        playback_policies: [isSignedPlaybackEnabled() ? "signed" : "public"],
        passthrough: lessonId,
      },
    });

    if (!upload.url) throw new UserFacingError("Mux didn't return an upload URL. Check your Mux credentials.");

    await db.videoAsset.upsert({
      where: { lessonId },
      create: { lessonId, muxUploadId: upload.id, status: "WAITING_UPLOAD" },
      update: { muxUploadId: upload.id, muxAssetId: null, muxPlaybackId: null, status: "WAITING_UPLOAD", durationSeconds: null },
    });
    await db.lesson.update({ where: { id: lessonId }, data: { type: "VIDEO" } });
    return { uploadUrl: upload.url };
  });
}

export async function deleteAttachment(attachmentId: string) {
  return runAction(async () => {
    const att = await db.attachment.findUnique({
      where: { id: id.parse(attachmentId) },
      select: { fileKey: true, courseId: true, lesson: { select: { module: { select: { courseId: true } } } } },
    });
    const courseId = att?.courseId ?? att?.lesson?.module.courseId;
    if (!att || !courseId) throw new UserFacingError("File not found.");
    await assertCanManageCourse(courseId);
    await db.attachment.delete({ where: { id: attachmentId } });
    const { UTApi } = await import("uploadthing/server");
    await new UTApi().deleteFiles(att.fileKey).catch((e) => console.error("UploadThing delete failed", e));
    revalidateCourse(courseId);
  });
}

// ── Quizzes ────────────────────────────────────────────────────────────────

/** Saves a module's quiz in one go. Existing questions/options keep their ids so attempt history survives edits. */
export async function saveQuiz(moduleId: string, input: unknown) {
  return runAction(async () => {
    const courseId = await courseIdForModule(moduleId);
    await assertCanManageCourse(courseId);
    const data = quizSchema.parse(input);
    const { questions, ...settings } = data;

    await db.$transaction(async (tx) => {
      const quiz = await tx.quiz.upsert({
        where: { moduleId },
        create: { moduleId, ...settings, description: settings.description || null },
        update: { ...settings, description: settings.description || null },
      });

      const existing = await tx.question.findMany({ where: { quizId: quiz.id }, select: { id: true, options: { select: { id: true } } } });
      const keepIds = new Set(questions.map((q) => q.id).filter(Boolean));
      await tx.question.deleteMany({ where: { quizId: quiz.id, id: { notIn: [...keepIds] as string[] } } });

      for (const [position, q] of questions.entries()) {
        const fields = { type: q.type, prompt: q.prompt, explanation: q.explanation || null, points: q.points, position };
        const prev = q.id ? existing.find((e) => e.id === q.id) : undefined;
        if (!prev) {
          await tx.question.create({
            data: { quizId: quiz.id, ...fields, options: { create: q.options.map((o, i) => ({ text: o.text, isCorrect: o.isCorrect, position: i })) } },
          });
          continue;
        }
        await tx.question.update({ where: { id: prev.id }, data: fields });
        const keepOptions = new Set(q.options.map((o) => o.id).filter(Boolean));
        await tx.answerOption.deleteMany({ where: { questionId: prev.id, id: { notIn: [...keepOptions] as string[] } } });
        for (const [i, o] of q.options.entries()) {
          if (o.id && prev.options.some((p) => p.id === o.id)) {
            await tx.answerOption.update({ where: { id: o.id }, data: { text: o.text, isCorrect: o.isCorrect, position: i } });
          } else {
            await tx.answerOption.create({ data: { questionId: prev.id, text: o.text, isCorrect: o.isCorrect, position: i } });
          }
        }
      }
    });
    revalidateCourse(courseId);
  });
}

export async function deleteQuiz(moduleId: string) {
  return runAction(async () => {
    const courseId = await courseIdForModule(moduleId);
    await assertCanManageCourse(courseId);
    await db.quiz.deleteMany({ where: { moduleId } });
    revalidateCourse(courseId);
  });
}
