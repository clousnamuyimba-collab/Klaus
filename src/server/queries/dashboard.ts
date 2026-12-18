import "server-only";
import { db } from "@/lib/db";

export async function getMyEnrollments(userId: string) {
  return db.enrollment.findMany({
    where: { userId, status: { in: ["ACTIVE", "COMPLETED"] } },
    orderBy: [{ lastAccessedAt: { sort: "desc", nulls: "last" } }, { enrolledAt: "desc" }],
    select: {
      id: true,
      status: true,
      progressPercent: true,
      completedAt: true,
      accessExpiresAt: true,
      course: {
        select: { slug: true, title: true, imageUrl: true, lessonCount: true, instructor: { select: { name: true } } },
      },
      certificate: { select: { verificationCode: true } },
    },
  });
}
