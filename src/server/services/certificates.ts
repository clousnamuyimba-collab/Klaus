import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { generateVerificationCode } from "@/lib/certificates/code";

/**
 * Issues a certificate for a completed enrollment. Idempotent: returns the
 * existing certificate if one was already issued.
 */
export async function issueCertificate(enrollmentId: string, tx: Prisma.TransactionClient = db) {
  const existing = await tx.certificate.findUnique({ where: { enrollmentId } });
  if (existing) return existing;

  const enrollment = await tx.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    select: {
      userId: true,
      courseId: true,
      user: { select: { name: true, email: true } },
      course: { select: { title: true, instructor: { select: { name: true } } } },
    },
  });

  // Retry on the (astronomically unlikely) chance of a code collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateVerificationCode();
    const clash = await tx.certificate.findUnique({ where: { verificationCode: code }, select: { id: true } });
    if (clash) continue;
    return tx.certificate.create({
      data: {
        verificationCode: code,
        enrollmentId,
        userId: enrollment.userId,
        courseId: enrollment.courseId,
        recipientName: enrollment.user.name ?? enrollment.user.email,
        courseTitle: enrollment.course.title,
        instructorName: enrollment.course.instructor.name ?? "Instructor",
      },
    });
  }
  throw new Error("Could not generate a unique certificate code");
}

export async function getCertificateByCode(code: string) {
  return db.certificate.findUnique({
    where: { verificationCode: code },
    select: {
      id: true,
      verificationCode: true,
      recipientName: true,
      courseTitle: true,
      instructorName: true,
      issuedAt: true,
      revokedAt: true,
      revokeReason: true,
      userId: true,
      course: { select: { slug: true, durationSeconds: true, level: true } },
    },
  });
}
