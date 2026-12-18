import "server-only";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertCanManageCourse, AuthError } from "@/lib/auth/rbac";

const f = createUploadthing();

async function authorizeCourse(courseId: string) {
  try {
    await assertCanManageCourse(courseId);
  } catch (e) {
    throw new UploadThingError(e instanceof AuthError ? e.message : "Unauthorized");
  }
}

/** Every upload checks that the user may manage the course it belongs to. */
export const fileRouter = {
  courseImage: f({ image: { maxFileSize: "4MB", maxFileCount: 1 } })
    .input(z.object({ courseId: z.cuid() }))
    .middleware(async ({ input }) => {
      await authorizeCourse(input.courseId);
      return { courseId: input.courseId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      await db.course.update({ where: { id: metadata.courseId }, data: { imageUrl: file.ufsUrl } });
      return { url: file.ufsUrl };
    }),

  syllabusPdf: f({ pdf: { maxFileSize: "16MB", maxFileCount: 1 } })
    .input(z.object({ courseId: z.cuid() }))
    .middleware(async ({ input }) => {
      await authorizeCourse(input.courseId);
      return { courseId: input.courseId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      await db.course.update({ where: { id: metadata.courseId }, data: { syllabusPdfUrl: file.ufsUrl } });
      return { url: file.ufsUrl };
    }),

  lessonAttachment: f({
    pdf: { maxFileSize: "32MB", maxFileCount: 5 },
    image: { maxFileSize: "8MB", maxFileCount: 5 },
    blob: { maxFileSize: "32MB", maxFileCount: 5 },
  })
    .input(z.object({ lessonId: z.cuid() }))
    .middleware(async ({ input }) => {
      const lesson = await db.lesson.findUnique({ where: { id: input.lessonId }, select: { module: { select: { courseId: true } } } });
      if (!lesson) throw new UploadThingError("Lesson not found");
      await authorizeCourse(lesson.module.courseId);
      return { lessonId: input.lessonId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      await db.attachment.create({
        data: {
          lessonId: metadata.lessonId,
          name: file.name,
          url: file.ufsUrl,
          fileKey: file.key,
          mimeType: file.type,
          sizeBytes: file.size,
        },
      });
      return { url: file.ufsUrl };
    }),
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;
