/**
 * Runs the real chat and exam server actions against PostgreSQL. Only the
 * sign-in is simulated: getCurrentUser() returns whichever test user is
 * "signed in". Next.js-only helpers (revalidatePath, redirect) are stubbed.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const hasDb = !!process.env.DATABASE_URL;
const run = `itest2_${Date.now().toString(36)}`;
let signedIn: { id: string; role: "STUDENT" | "INSTRUCTOR" | "ADMIN" } | null = null;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error(`REDIRECT:${url}`), { digest: `NEXT_REDIRECT;${url}` });
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/auth/rbac", async (orig) => {
  const actual = await orig<typeof import("@/lib/auth/rbac")>();
  const { db } = await import("@/lib/db");
  const current = async () => (signedIn ? db.user.findUnique({ where: { id: signedIn.id } }) : null);
  return {
    ...actual,
    getCurrentUser: current,
    assertUser: async () => {
      const u = await current();
      if (!u) throw new actual.AuthError("You need to sign in.", 401);
      return u;
    },
    assertRole: async (role: "STUDENT" | "INSTRUCTOR" | "ADMIN") => {
      const u = await current();
      const rank = { STUDENT: 0, INSTRUCTOR: 1, ADMIN: 2 };
      if (!u || rank[u.role] < rank[role]) throw new actual.AuthError("You don't have permission to do that.");
      return u;
    },
  };
});

describe.skipIf(!hasDb)("chat groups and exams (server actions)", () => {
  let db: typeof import("@/lib/db").db;
  let chat: typeof import("@/server/actions/chat");
  let exams: typeof import("@/server/actions/exams");
  let chatService: typeof import("@/server/services/chat");
  let teacher = "";
  let alice = "";
  let bob = "";
  let groupId = "";

  const as = (id: string, role: "STUDENT" | "INSTRUCTOR" = "STUDENT") => (signedIn = { id, role });
  const redirectTarget = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return String((e as Error).message).replace("REDIRECT:", "");
    }
    return null;
  };

  beforeAll(async () => {
    ({ db } = await import("@/lib/db"));
    chat = await import("@/server/actions/chat");
    exams = await import("@/server/actions/exams");
    chatService = await import("@/server/services/chat");
    teacher = (await db.user.create({ data: { clerkId: `${run}_t`, email: `${run}_t@test.invalid`, name: "Teacher T", role: "INSTRUCTOR" } })).id;
    alice = (await db.user.create({ data: { clerkId: `${run}_a`, email: `${run}_a@test.invalid`, name: "Alice" } })).id;
    bob = (await db.user.create({ data: { clerkId: `${run}_b`, email: `${run}_b@test.invalid`, name: "Bob" } })).id;
  });

  afterAll(async () => {
    await db.chatGroup.deleteMany({ where: { createdBy: { clerkId: { startsWith: run } } } });
    await db.user.deleteMany({ where: { clerkId: { startsWith: run } } });
    await db.$disconnect();
  });

  it("creates a group and lets people join by invite link", async () => {
    as(teacher, "INSTRUCTOR");
    const fd = new FormData();
    fd.set("name", "S4 Biology");
    const target = await redirectTarget(chat.createGroup(undefined, fd));
    groupId = target!.split("/").pop()!;
    const group = await db.chatGroup.findUniqueOrThrow({ where: { id: groupId } });

    as(alice);
    expect(await redirectTarget(chat.joinGroup(group.inviteCode))).toBe(`/chat/${groupId}`);
    expect(await db.chatMember.count({ where: { groupId } })).toBe(2);
    // Joining twice doesn't duplicate membership or the "joined" message.
    await redirectTarget(chat.joinGroup(group.inviteCode));
    expect(await db.chatMember.count({ where: { groupId } })).toBe(2);
  });

  it("sends messages, detects YouTube links, replies and reactions", async () => {
    as(alice);
    const sent = await chat.sendMessage({ groupId, body: "Look: https://youtu.be/dQw4w9WgXcQ" });
    expect(sent.ok).toBe(true);
    const msgId = sent.ok ? sent.data.id : "";
    as(teacher, "INSTRUCTOR");
    await chat.sendMessage({ groupId, body: "Nice find", replyToId: msgId });
    await chat.toggleReaction(msgId, "👍");
    expect((await chat.toggleReaction(msgId, "💩")).ok).toBe(false); // not an allowed reaction

    const view = await chatService.loadMessages(groupId, alice);
    const mine = view.find((m) => m.id === msgId)!;
    expect(mine).toMatchObject({ youtubeId: "dQw4w9WgXcQ", mine: true });
    expect(mine.reactions).toEqual([{ emoji: "👍", count: 1, mine: false }]);
    expect(view.at(-1)!.replyTo?.name).toBe("Alice");
  });

  it("keeps outsiders out", async () => {
    as(bob);
    const res = await chat.sendMessage({ groupId, body: "let me in" });
    expect(res).toMatchObject({ ok: false, message: "You're not a member of this group." });
  });

  it("enforces announcement mode and admin-only actions", async () => {
    as(alice);
    expect((await chat.updateGroup(groupId, { onlyAdminsCanPost: true })).ok).toBe(false);
    as(teacher, "INSTRUCTOR");
    expect((await chat.updateGroup(groupId, { onlyAdminsCanPost: true })).ok).toBe(true);
    as(alice);
    expect(await chat.sendMessage({ groupId, body: "hi" })).toMatchObject({ ok: false });
    as(teacher, "INSTRUCTOR");
    await chat.updateGroup(groupId, { onlyAdminsCanPost: false });
  });

  it("runs polls: single choice replaces the vote, closed polls reject votes", async () => {
    as(teacher, "INSTRUCTOR");
    expect((await chat.createPoll({ groupId, question: "Best day?", options: ["Mon", "Tue", ""], allowMultiple: false })).ok).toBe(true);
    const poll = await db.chatPoll.findFirstOrThrow({ where: { message: { groupId } } });
    expect(poll.options).toEqual(["Mon", "Tue"]);
    as(alice);
    await chat.votePoll(poll.id, 0);
    await chat.votePoll(poll.id, 1);
    expect(await db.chatPollVote.findMany({ where: { pollId: poll.id }, select: { optionIndex: true } })).toEqual([{ optionIndex: 1 }]);
    as(teacher, "INSTRUCTOR");
    await chat.closePoll(poll.id);
    as(alice);
    expect((await chat.votePoll(poll.id, 0)).ok).toBe(false);
  });

  it("only lets authors edit and authors/admins delete", async () => {
    as(alice);
    const res = await chat.sendMessage({ groupId, body: "typo" });
    const id = res.ok ? res.data.id : "";
    as(teacher, "INSTRUCTOR");
    expect((await chat.editMessage(id, "hacked")).ok).toBe(false);
    as(alice);
    expect((await chat.editMessage(id, "fixed")).ok).toBe(true);
    as(teacher, "INSTRUCTOR");
    expect((await chat.deleteMessage(id)).ok).toBe(true); // admin may delete
    const view = await chatService.loadMessages(groupId, alice);
    expect(view.find((m) => m.id === id)).toMatchObject({ deleted: true, body: null });
  });

  it("builds, takes and marks an exam end to end", async () => {
    as(alice);
    expect(await redirectTarget(exams.createExam(new FormData()))).toMatch(/permission/); // students can't create exams

    as(teacher, "INSTRUCTOR");
    const fd = new FormData();
    fd.set("title", "Unit test exam");
    const examId = (await redirectTarget(exams.createExam(fd)))!.split("/")[2]!;
    const saved = await exams.saveExam(examId, {
      title: "Unit test exam",
      passingScore: 60,
      maxAttempts: 1,
      shuffleQuestions: true,
      showResults: true,
      isPublished: true,
      durationMinutes: 30,
      questions: [
        { type: "SINGLE_CHOICE", prompt: "2+2?", options: ["3", "4"], correctAnswers: ["1"], points: 1 },
        { type: "SHORT_ANSWER", prompt: "Capital of Uganda?", correctAnswers: ["Kampala"], points: 1 },
        { type: "ESSAY", prompt: "Why?", points: 3 },
      ],
    });
    expect(saved).toMatchObject({ ok: true });
    const exam = await db.exam.findUniqueOrThrow({ where: { id: examId }, include: { questions: true } });

    as(alice);
    const started = await exams.startExam(exam.accessCode);
    if (!started.ok) throw new Error(started.message);
    // Answers are never sent to the browser.
    expect(JSON.stringify(started.data.questions)).not.toContain("correctAnswers");
    expect(started.data.questions).toHaveLength(3);
    expect(started.data.deadline).not.toBeNull();

    const byType = Object.fromEntries(exam.questions.map((q) => [q.type, q.id]));
    const answers = { [byType.SINGLE_CHOICE!]: ["1"], [byType.SHORT_ANSWER!]: [" kampala "], [byType.ESSAY!]: ["Because reasons."] };
    expect((await exams.saveExamAnswers(started.data.attemptId, answers)).ok).toBe(true);
    // Resuming returns the saved answers.
    const resumed = await exams.startExam(exam.accessCode);
    expect(resumed.ok && resumed.data.answers).toEqual(answers);

    const submitted = await exams.submitExam(started.data.attemptId, answers);
    if (!submitted.ok) throw new Error(submitted.message);
    expect(submitted.data).toMatchObject({ status: "SUBMITTED", pendingReview: true });
    expect((await exams.startExam(exam.accessCode)).ok).toBe(false); // only 1 attempt allowed

    // Bob (not the teacher) can't mark; the teacher can.
    as(bob);
    expect((await exams.markQuestion(started.data.attemptId, byType.ESSAY!, 3, "")).ok).toBe(false);
    as(teacher, "INSTRUCTOR");
    expect((await exams.markQuestion(started.data.attemptId, byType.ESSAY!, 2, "Good start")).ok).toBe(true);
    const attempt = await db.examAttempt.findUniqueOrThrow({ where: { id: started.data.attemptId } });
    expect(attempt).toMatchObject({ status: "GRADED", score: 80, passed: true, pointsEarned: 4, pointsTotal: 5 });
  });
});
