"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customAlphabet } from "nanoid";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { assertRole, assertUser } from "@/lib/auth/rbac";
import { shuffle } from "@/lib/learning/grading";
import { attemptDeadline, gradeExam, isTimeUp, summarize, type Answers, type Grades } from "@/lib/learning/exam-grading";
import { examSchema, examQuestionSchema } from "@/lib/validations/exams";
import { AI_MODEL, consumeAiQuota, getAnthropic, textOf } from "@/lib/ai";
import { runAction, UserFacingError } from "./result";

const accessCode = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 10);
const id = z.cuid();
const answersSchema = z.record(z.string(), z.array(z.string().max(20_000)).max(20));

// ── Authoring ──────────────────────────────────────────────────────────────

export async function createExam(formData: FormData) {
  const user = await assertRole("INSTRUCTOR");
  const title = z.string().trim().min(3).max(150).safeParse(formData.get("title"));
  if (!title.success) redirect("/exams/new?error=1");
  const exam = await db.exam.create({ data: { title: title.data, creatorId: user.id, accessCode: accessCode() } });
  redirect(`/exams/${exam.id}/edit`);
}

async function assertExamOwner(examId: string) {
  const user = await assertRole("INSTRUCTOR");
  const exam = await db.exam.findUnique({ where: { id: id.parse(examId) }, select: { id: true, creatorId: true } });
  if (!exam || (exam.creatorId !== user.id && user.role !== "ADMIN")) throw new UserFacingError("Exam not found.");
  return user;
}

/** Saves settings and questions. Existing questions keep their ids, so earlier answers stay linked. */
export async function saveExam(examId: string, input: unknown) {
  return runAction(async () => {
    const user = await assertExamOwner(examId);
    const { questions, ...settings } = examSchema.parse(input);
    if (settings.isPublished && questions.length === 0) throw new UserFacingError("Add at least one question before publishing.");
    if (settings.opensAt && settings.closesAt && settings.closesAt <= settings.opensAt) throw new UserFacingError("The closing time must be after the opening time.");
    if (settings.groupId) {
      const m = await db.chatMember.findUnique({ where: { groupId_userId: { groupId: settings.groupId, userId: user.id } } });
      if (!m) throw new UserFacingError("You can only link exams to groups you're in.");
    }

    await db.$transaction(async (tx) => {
      await tx.exam.update({
        where: { id: examId },
        data: { ...settings, opensAt: settings.opensAt ?? null, closesAt: settings.closesAt ?? null, durationMinutes: settings.durationMinutes ?? null },
      });
      const existing = new Set((await tx.examQuestion.findMany({ where: { examId }, select: { id: true } })).map((q) => q.id));
      const keep = questions.map((q) => q.id).filter((x): x is string => !!x && existing.has(x));
      await tx.examQuestion.deleteMany({ where: { examId, id: { notIn: keep } } });
      for (const [position, q] of questions.entries()) {
        const data = {
          position,
          type: q.type,
          prompt: q.prompt,
          mediaUrl: q.mediaUrl,
          options: q.type === "TRUE_FALSE" ? ["True", "False"] : q.type === "SHORT_ANSWER" || q.type === "ESSAY" ? [] : q.options,
          correctAnswers: q.type === "ESSAY" ? [] : q.correctAnswers.filter(Boolean),
          points: q.points,
          explanation: q.explanation,
        };
        if (q.id && existing.has(q.id)) await tx.examQuestion.update({ where: { id: q.id }, data });
        else await tx.examQuestion.create({ data: { ...data, examId } });
      }
    });
    revalidatePath(`/exams/${examId}/edit`);
    revalidatePath("/exams");
  });
}

export async function deleteExam(examId: string) {
  const res = await runAction(async () => {
    await assertExamOwner(examId);
    await db.exam.delete({ where: { id: examId } });
  });
  if (res.ok) redirect("/exams");
  return res;
}

const generateSchema = z.object({
  topic: z.string().trim().max(300).optional(),
  sourceText: z.string().trim().max(30_000).optional(),
  count: z.coerce.number().int().min(1).max(30),
  difficulty: z.enum(["easy", "medium", "hard"]),
  types: z.array(z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "ESSAY"])).min(1),
});

/** Drafts questions with Claude from a topic or pasted notes. Nothing is saved until the teacher saves the exam. */
export async function generateExamQuestions(input: unknown) {
  return runAction(async () => {
    const user = await assertRole("INSTRUCTOR");
    const g = generateSchema.parse(input);
    if (!g.topic && !g.sourceText) throw new UserFacingError("Enter a topic or paste some notes.");
    await consumeAiQuota(user.id, user.role);

    const prompt = `Write ${g.count} ${g.difficulty} exam questions${g.topic ? ` about: ${g.topic}` : ""}.
Allowed question types: ${g.types.join(", ")}. Mix them sensibly.
${g.sourceText ? `Base every question strictly on this material:\n<material>\n${g.sourceText}\n</material>\n` : ""}
Reply with ONLY a JSON array, no prose. Each item:
{"type": one of the allowed types,
 "prompt": "question text",
 "options": ["..."] (4 options for SINGLE_CHOICE/MULTIPLE_CHOICE; [] otherwise),
 "correctAnswers": SINGLE_CHOICE/MULTIPLE_CHOICE → indexes of correct options as strings e.g. ["2"]; TRUE_FALSE → ["0"] for True or ["1"] for False; SHORT_ANSWER → 1-3 accepted short answers; ESSAY → [],
 "points": 1 for choice/true-false/short, 5 for essay,
 "explanation": "one sentence on why the answer is right (for ESSAY: what a good answer includes)"}`;

    const reply = await getAnthropic().messages.create({
      model: AI_MODEL,
      max_tokens: 8000,
      system: "You are an experienced teacher who writes clear, fair, unambiguous exam questions. Output valid JSON only.",
      messages: [{ role: "user", content: prompt }],
    });
    const text = textOf(reply);
    const json = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new UserFacingError("The AI's answer couldn't be read. Please try again.");
    }
    const parsed = z.array(z.unknown()).parse(raw);
    const questions = parsed
      .map((q) => examQuestionSchema.safeParse(q))
      .filter((r) => r.success)
      .map((r) => r.data)
      .filter((q) => g.types.includes(q.type));
    if (!questions.length) throw new UserFacingError("The AI didn't produce usable questions. Try a more specific topic.");
    return questions;
  });
}

// ── Taking ─────────────────────────────────────────────────────────────────

type TakerQuestion = { id: string; type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "ESSAY"; prompt: string; mediaUrl: string | null; options: string[]; points: number };

async function loadExamByCode(code: string) {
  const exam = await db.exam.findUnique({ where: { accessCode: z.string().max(40).parse(code) } });
  if (!exam || !exam.isPublished) throw new UserFacingError("This exam isn't available.");
  return exam;
}

async function assertCanTake(exam: { groupId: string | null; creatorId: string }, userId: string) {
  if (!exam.groupId || exam.creatorId === userId) return;
  const m = await db.chatMember.findUnique({ where: { groupId_userId: { groupId: exam.groupId, userId } } });
  if (!m) throw new UserFacingError("This exam is only for members of its group.");
}

export async function startExam(code: string) {
  return runAction(async () => {
    const user = await assertUser();
    const exam = await loadExamByCode(code);
    await assertCanTake(exam, user.id);
    const now = new Date();
    if (exam.opensAt && exam.opensAt > now) throw new UserFacingError(`This exam opens on ${exam.opensAt.toLocaleString("en-GB")}.`);
    if (exam.closesAt && exam.closesAt < now) throw new UserFacingError("This exam has closed.");

    let attempt = await db.examAttempt.findFirst({ where: { examId: exam.id, userId: user.id, status: "IN_PROGRESS" } });
    if (attempt && isTimeUp(attempt.startedAt, exam.durationMinutes, exam.closesAt)) {
      await finalizeAttempt(attempt.id);
      attempt = null;
    }
    if (!attempt) {
      const used = await db.examAttempt.count({ where: { examId: exam.id, userId: user.id } });
      if (used >= exam.maxAttempts) throw new UserFacingError("You've used all your attempts for this exam.");
      const ids = (await db.examQuestion.findMany({ where: { examId: exam.id }, orderBy: { position: "asc" }, select: { id: true } })).map((q) => q.id);
      attempt = await db.examAttempt.create({
        data: { examId: exam.id, userId: user.id, questionOrder: exam.shuffleQuestions ? shuffle(ids) : ids },
      });
    }

    const rows = await db.examQuestion.findMany({
      where: { examId: exam.id },
      select: { id: true, type: true, prompt: true, mediaUrl: true, options: true, points: true }, // never the answers
    });
    const byId = new Map(rows.map((q) => [q.id, q]));
    const questions: TakerQuestion[] = attempt.questionOrder.flatMap((qid) => {
      const q = byId.get(qid);
      return q ? [q] : [];
    });
    const deadline = attemptDeadline(attempt.startedAt, exam.durationMinutes, exam.closesAt);
    return { attemptId: attempt.id, questions, answers: attempt.answers as Answers, deadline: deadline?.toISOString() ?? null };
  });
}

async function loadOwnAttempt(attemptId: string, userId: string) {
  const attempt = await db.examAttempt.findFirst({ where: { id: id.parse(attemptId), userId }, include: { exam: true } });
  if (!attempt) throw new UserFacingError("Attempt not found.");
  return attempt;
}

/** Autosave while the learner works. Rejected once time is up. */
export async function saveExamAnswers(attemptId: string, answers: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const attempt = await loadOwnAttempt(attemptId, user.id);
    if (attempt.status !== "IN_PROGRESS") throw new UserFacingError("This attempt was already submitted.");
    if (isTimeUp(attempt.startedAt, attempt.exam.durationMinutes, attempt.exam.closesAt)) {
      await finalizeAttempt(attempt.id);
      throw new UserFacingError("Time is up — your saved answers were submitted.");
    }
    await db.examAttempt.update({ where: { id: attempt.id }, data: { answers: answersSchema.parse(answers) } });
  });
}

export async function submitExam(attemptId: string, answers: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const attempt = await loadOwnAttempt(attemptId, user.id);
    if (attempt.status === "IN_PROGRESS") {
      // After the deadline, only answers saved in time count.
      if (!isTimeUp(attempt.startedAt, attempt.exam.durationMinutes, attempt.exam.closesAt)) {
        await db.examAttempt.update({ where: { id: attempt.id }, data: { answers: answersSchema.parse(answers) } });
      }
      await finalizeAttempt(attempt.id);
    }
    return getAttemptResult(attempt.id, user.id);
  });
}

/** Auto-grades an attempt. Attempts with unmarked essays stay SUBMITTED until the teacher marks them. */
async function finalizeAttempt(attemptId: string) {
  const attempt = await db.examAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { exam: { include: { questions: true } } } });
  const result = gradeExam(attempt.exam.questions, attempt.answers as Answers);
  const passed = result.pending ? null : result.score >= attempt.exam.passingScore;
  await db.examAttempt.updateMany({
    where: { id: attemptId, status: "IN_PROGRESS" },
    data: {
      status: result.pending ? "SUBMITTED" : "GRADED",
      submittedAt: new Date(),
      gradedAt: result.pending ? null : new Date(),
      grades: result.grades as unknown as Prisma.InputJsonValue,
      pointsEarned: result.pointsEarned,
      pointsTotal: result.pointsTotal,
      score: result.score,
      passed,
    },
  });
}

async function getAttemptResult(attemptId: string, userId: string) {
  const a = await db.examAttempt.findFirstOrThrow({
    where: { id: attemptId, userId },
    include: { exam: { include: { questions: { orderBy: { position: "asc" } } } } },
  });
  const show = a.exam.showResults;
  const grades = (a.grades ?? {}) as Grades;
  return {
    status: a.status,
    score: show ? a.score : null,
    passed: show ? a.passed : null,
    passingScore: a.exam.passingScore,
    pendingReview: a.status === "SUBMITTED",
    review: show
      ? a.exam.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          type: q.type,
          options: q.options,
          yourAnswer: (a.answers as Answers)[q.id] ?? [],
          correctAnswers: q.correctAnswers,
          points: grades[q.id]?.points ?? null,
          max: q.points,
          feedback: grades[q.id]?.feedback ?? null,
          explanation: q.explanation,
        }))
      : null,
  };
}

export async function getMyExamResult(attemptId: string) {
  return runAction(async () => {
    const user = await assertUser();
    return getAttemptResult(id.parse(attemptId), user.id);
  });
}

// ── Marking ────────────────────────────────────────────────────────────────

async function loadAttemptForMarking(attemptId: string) {
  const user = await assertRole("INSTRUCTOR");
  const attempt = await db.examAttempt.findUnique({ where: { id: id.parse(attemptId) }, include: { exam: { include: { questions: true } } } });
  if (!attempt || (attempt.exam.creatorId !== user.id && user.role !== "ADMIN")) throw new UserFacingError("Attempt not found.");
  return { user, attempt };
}

export async function markQuestion(attemptId: string, questionId: string, points: number, feedback: string) {
  return runAction(async () => {
    const { attempt } = await loadAttemptForMarking(attemptId);
    const q = attempt.exam.questions.find((x) => x.id === questionId);
    if (!q) throw new UserFacingError("Question not found.");
    if (attempt.status === "IN_PROGRESS") throw new UserFacingError("The learner hasn't submitted yet.");
    const grades = { ...((attempt.grades ?? {}) as Grades) };
    grades[q.id] = { points: z.number().min(0).max(q.points).parse(points), max: q.points, feedback: z.string().max(3000).parse(feedback) || undefined };
    const s = summarize(grades, attempt.exam.passingScore);
    await db.examAttempt.update({
      where: { id: attempt.id },
      data: {
        grades: s.grades as unknown as Prisma.InputJsonValue,
        pointsEarned: s.pointsEarned,
        score: s.score,
        passed: s.passed,
        status: s.pending ? "SUBMITTED" : "GRADED",
        gradedAt: s.pending ? null : new Date(),
      },
    });
    revalidatePath(`/exams/${attempt.examId}/results`);
  });
}

/** Asks Claude for a suggested mark and feedback on an essay answer. The teacher decides. */
export async function suggestEssayMark(attemptId: string, questionId: string) {
  return runAction(async () => {
    const { user, attempt } = await loadAttemptForMarking(attemptId);
    const q = attempt.exam.questions.find((x) => x.id === questionId);
    const answer = ((attempt.answers as Answers)[questionId] ?? []).join("\n").trim();
    if (!q || !answer) throw new UserFacingError("There's no answer to mark.");
    await consumeAiQuota(user.id, user.role);
    const reply = await getAnthropic().messages.create({
      model: AI_MODEL,
      max_tokens: 600,
      system: "You are a fair, encouraging examiner. Reply with JSON only.",
      messages: [
        {
          role: "user",
          content: `Question (worth ${q.points} points): ${q.prompt}\n${q.explanation ? `Marking guide: ${q.explanation}\n` : ""}\nStudent answer:\n<answer>\n${answer.slice(0, 15_000)}\n</answer>\n\nReply as {"points": number between 0 and ${q.points}, "feedback": "2-3 sentences of feedback addressed to the student"}`,
        },
      ],
    });
    const text = textOf(reply);
    const parsed = z
      .object({ points: z.coerce.number(), feedback: z.string() })
      .safeParse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1) || "{}"));
    if (!parsed.success) throw new UserFacingError("The AI's suggestion couldn't be read. Please try again.");
    return { points: Math.max(0, Math.min(q.points, Math.round(parsed.data.points * 2) / 2)), feedback: parsed.data.feedback };
  });
}
