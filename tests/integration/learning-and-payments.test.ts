/**
 * Runs against a real PostgreSQL database (DATABASE_URL), with migrations
 * applied. Creates its own data under a unique prefix and removes it after.
 * Skipped automatically when no database is configured.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;
const run = `itest_${Date.now().toString(36)}`;

// Modules are imported lazily so that, without a database, nothing touches Prisma.
const load = async () => ({
  ...(await import("@/lib/db")),
  ...(await import("@/server/services/progress")),
  ...(await import("@/server/services/payments")),
});

describe.skipIf(!hasDb)("course completion, certificates and payments", () => {
  let db: Awaited<ReturnType<typeof load>>["db"];
  let recalculateEnrollment: Awaited<ReturnType<typeof load>>["recalculateEnrollment"];
  let fulfillPayment: Awaited<ReturnType<typeof load>>["fulfillPayment"];
  let refundPayment: Awaited<ReturnType<typeof load>>["refundPayment"];

  let studentId = "";
  let courseId = "";
  let lessonIds: string[] = [];
  let quizId = "";

  beforeAll(async () => {
    ({ db, recalculateEnrollment, fulfillPayment, refundPayment } = await load());
    const instructor = await db.user.create({
      data: { clerkId: `${run}_inst`, email: `${run}_inst@test.invalid`, name: "Test Instructor", role: "INSTRUCTOR", instructorProfile: { create: { headline: "h", bio: "b", revenueShareBp: 6000 } } },
    });
    const student = await db.user.create({ data: { clerkId: `${run}_stu`, email: `${run}_stu@test.invalid`, name: "Test Student" } });
    studentId = student.id;
    const course = await db.course.create({
      data: {
        slug: `${run}-course`,
        title: "Integration Course",
        status: "PUBLISHED",
        price: 5000,
        currency: "USD",
        instructorId: instructor.id,
        modules: {
          create: [
            { title: "M1", position: 0, isPublished: true, lessons: { create: [{ title: "L1", position: 0, isPublished: true, type: "ARTICLE" }, { title: "L2", position: 1, isPublished: true, type: "ARTICLE" }] } },
          ],
        },
      },
      include: { modules: { include: { lessons: true } } },
    });
    courseId = course.id;
    lessonIds = course.modules[0]!.lessons.map((l) => l.id);
    const quiz = await db.quiz.create({ data: { moduleId: course.modules[0]!.id, title: "Q", isPublished: true, questions: { create: [{ prompt: "?", position: 0, options: { create: [{ text: "yes", isCorrect: true, position: 0 }] } }] } } });
    quizId = quiz.id;
  });

  afterAll(async () => {
    await db.certificate.deleteMany({ where: { courseId } });
    await db.payment.deleteMany({ where: { userId: studentId } });
    await db.course.deleteMany({ where: { id: courseId } });
    await db.user.deleteMany({ where: { clerkId: { startsWith: run } } });
    await db.$disconnect();
  });

  it("fulfils a payment exactly once, with the instructor's revenue share", async () => {
    await db.payment.create({ data: { userId: studentId, courseId, provider: "FLUTTERWAVE", method: "MOBILE_MONEY", providerRef: `${run}_tx`, amount: 5000, currency: "USD" } });

    const results = await Promise.allSettled([fulfillPayment(`${run}_tx`), fulfillPayment(`${run}_tx`), fulfillPayment(`${run}_tx`)]);
    const firstTime = results.filter((r) => r.status === "fulfilled" && !r.value.alreadyProcessed);
    expect(firstTime).toHaveLength(1);

    const payment = await db.payment.findUniqueOrThrow({ where: { providerRef: `${run}_tx` } });
    expect(payment).toMatchObject({ status: "SUCCEEDED", instructorEarning: 3000, platformFee: 2000 });
    const enrollment = await db.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: studentId, courseId } } });
    expect(enrollment).toMatchObject({ status: "ACTIVE", source: "PURCHASE", paymentId: payment.id });
    expect((await db.course.findUniqueOrThrow({ where: { id: courseId } })).enrollmentCount).toBe(1);
  });

  it("issues exactly one certificate when the course reaches 100%", async () => {
    await db.lessonProgress.createMany({ data: lessonIds.map((lessonId) => ({ userId: studentId, lessonId, isCompleted: true })) });
    const beforeQuiz = await recalculateEnrollment(studentId, courseId);
    expect(beforeQuiz?.percent).toBe(66); // 2 of 3 items: the quiz is still pending
    expect(beforeQuiz?.becameComplete).toBe(false);

    await db.quizAttempt.create({ data: { userId: studentId, quizId, score: 100, passed: true, submittedAt: new Date() } });
    const [a, b] = await Promise.all([recalculateEnrollment(studentId, courseId), recalculateEnrollment(studentId, courseId)]);
    expect([a?.becameComplete, b?.becameComplete].filter(Boolean)).toHaveLength(1);

    const certs = await db.certificate.findMany({ where: { userId: studentId, courseId } });
    expect(certs).toHaveLength(1);
    expect(certs[0]!.recipientName).toBe("Test Student");
    expect((await db.course.findUniqueOrThrow({ where: { id: courseId } })).completionCount).toBe(1);
  });

  it("removes access after a full refund", async () => {
    const payment = await db.payment.findUniqueOrThrow({ where: { providerRef: `${run}_tx` } });
    await refundPayment(payment.id, true);
    const enrollment = await db.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId: studentId, courseId } } });
    expect(enrollment.status).toBe("REFUNDED");
  });
});
