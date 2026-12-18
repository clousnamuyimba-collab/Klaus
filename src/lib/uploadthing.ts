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

  /** Photos, videos, voice notes and documents sent in a chat group. The message is created here, on the server. */
  chatAttachment: f({
    image: { maxFileSize: "16MB", maxFileCount: 10 },
    video: { maxFileSize: "256MB", maxFileCount: 3 },
    audio: { maxFileSize: "32MB", maxFileCount: 3 },
    pdf: { maxFileSize: "64MB", maxFileCount: 10 },
    blob: { maxFileSize: "64MB", maxFileCount: 10 },
  })
    .input(z.object({ groupId: z.cuid(), caption: z.string().max(2000).optional(), replyToId: z.cuid().optional() }))
    .middleware(async ({ input }) => {
      const { getCurrentUser } = await import("@/lib/auth/rbac");
      const { assertCanPost } = await import("@/server/services/chat");
      const user = await getCurrentUser();
      if (!user) throw new UploadThingError("Please sign in");
      try {
        await assertCanPost(input.groupId, user.id);
      } catch (e) {
        throw new UploadThingError(e instanceof Error ? e.message : "Not allowed");
      }
      return { groupId: input.groupId, userId: user.id, caption: input.caption, replyToId: input.replyToId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const type = file.type.startsWith("image/")
        ? "IMAGE"
        : file.type.startsWith("video/")
          ? "VIDEO"
          : file.type.startsWith("audio/")
            ? "AUDIO"
            : "FILE";
      const msg = await db.chatMessage.create({
        data: {
          groupId: metadata.groupId,
          senderId: metadata.userId,
          type,
          body: metadata.caption?.trim() || null,
          replyToId: metadata.replyToId,
          attachmentUrl: file.ufsUrl,
          attachmentKey: file.key,
          attachmentName: file.name,
          attachmentMime: file.type,
          attachmentSize: file.size,
        },
      });
      await db.chatGroup.update({ where: { id: metadata.groupId }, data: { lastMessageAt: msg.createdAt } });
      return { messageId: msg.id };
    }),

  /** Images attached to exam questions. */
  examImage: f({ image: { maxFileSize: "8MB", maxFileCount: 1 } })
    .middleware(async () => {
      const { getCurrentUser } = await import("@/lib/auth/rbac");
      const user = await getCurrentUser();
      if (!user) throw new UploadThingError("Please sign in");
      return { userId: user.id };
    })
    .onUploadComplete(async ({ file }) => ({ url: file.ufsUrl })),
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;
