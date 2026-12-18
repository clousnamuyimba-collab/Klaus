"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customAlphabet } from "nanoid";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth/rbac";
import { findYouTubeId } from "@/lib/youtube";
import { ALLOWED_REACTIONS } from "@/lib/chat";
import { AI_MODEL, consumeAiQuota, getAnthropic, isAiEnabled, textOf, TUTOR_SYSTEM_PROMPT } from "@/lib/ai";
import { assertCanPost, assertMember, isGroupAdmin, postSystemMessage } from "@/server/services/chat";
import { runAction, UserFacingError } from "./result";

const inviteCode = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 12);
const id = z.cuid();
const displayName = (u: { name: string | null; email: string }) => u.name ?? u.email.split("@")[0]!;

// ── Groups ─────────────────────────────────────────────────────────────────

export async function createGroup(_: unknown, formData: FormData): Promise<{ error: string } | undefined> {
  const user = await assertUser();
  const parsed = z
    .object({ name: z.string().trim().min(2, "Give the group a name").max(80), description: z.string().trim().max(500).optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };

  const group = await db.chatGroup.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      inviteCode: inviteCode(),
      createdById: user.id,
      members: { create: { userId: user.id, role: "OWNER" } },
      messages: { create: { type: "SYSTEM", body: `${displayName(user)} created the group “${parsed.data.name}”` } },
    },
  });
  redirect(`/chat/${group.id}`);
}

export async function joinGroup(code: string) {
  const user = await assertUser();
  const group = await db.chatGroup.findUnique({ where: { inviteCode: z.string().max(40).parse(code) }, select: { id: true } });
  if (!group) redirect("/chat?invalid=1");
  const existing = await db.chatMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId: user.id } } });
  if (!existing) {
    await db.chatMember.create({ data: { groupId: group.id, userId: user.id } });
    await postSystemMessage(group.id, `${displayName(user)} joined using the invite link`);
  }
  redirect(`/chat/${group.id}`);
}

export async function updateGroup(groupId: string, input: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const m = await assertMember(id.parse(groupId), user.id);
    if (!isGroupAdmin(m.role)) throw new UserFacingError("Only group admins can change group settings.");
    const data = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        description: z.string().trim().max(500).optional(),
        onlyAdminsCanPost: z.boolean().optional(),
        avatarUrl: z.url().max(500).optional(),
      })
      .parse(input);
    await db.chatGroup.update({ where: { id: groupId }, data });
    if (data.onlyAdminsCanPost !== undefined) {
      await postSystemMessage(groupId, data.onlyAdminsCanPost ? "Only admins can send messages now" : "Everyone can send messages now");
    }
    revalidatePath(`/chat/${groupId}`);
  });
}

export async function resetInviteLink(groupId: string) {
  return runAction(async () => {
    const user = await assertUser();
    const m = await assertMember(id.parse(groupId), user.id);
    if (!isGroupAdmin(m.role)) throw new UserFacingError("Only group admins can reset the link.");
    const g = await db.chatGroup.update({ where: { id: groupId }, data: { inviteCode: inviteCode() } });
    return { inviteCode: g.inviteCode };
  });
}

export async function setMemberRole(groupId: string, userId: string, role: "ADMIN" | "MEMBER") {
  return runAction(async () => {
    const user = await assertUser();
    const me = await assertMember(id.parse(groupId), user.id);
    if (!isGroupAdmin(me.role)) throw new UserFacingError("Only group admins can do that.");
    const target = await assertMember(groupId, id.parse(userId));
    if (target.role === "OWNER") throw new UserFacingError("The group owner's role can't be changed.");
    await db.chatMember.update({ where: { id: target.id }, data: { role: z.enum(["ADMIN", "MEMBER"]).parse(role) } });
  });
}

export async function removeMember(groupId: string, userId: string) {
  return runAction(async () => {
    const user = await assertUser();
    const me = await assertMember(id.parse(groupId), user.id);
    const target = await assertMember(groupId, id.parse(userId));
    if (target.role === "OWNER") throw new UserFacingError("The owner can't be removed.");
    if (user.id !== userId && !isGroupAdmin(me.role)) throw new UserFacingError("Only group admins can remove people.");
    await db.chatMember.delete({ where: { id: target.id } });
    const who = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true } });
    await postSystemMessage(groupId, user.id === userId ? `${displayName(who)} left` : `${displayName(who)} was removed`);
  });
}

export async function leaveGroup(groupId: string) {
  const user = await assertUser();
  const me = await assertMember(id.parse(groupId), user.id);
  if (me.role === "OWNER") {
    // Hand ownership to the longest-standing admin or member; delete the group if nobody is left.
    const next = await db.chatMember.findFirst({
      where: { groupId, userId: { not: user.id } },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    });
    if (!next) {
      await db.chatGroup.delete({ where: { id: groupId } });
      redirect("/chat");
    }
    await db.chatMember.update({ where: { id: next.id }, data: { role: "OWNER" } });
  }
  await db.chatMember.delete({ where: { id: me.id } });
  await postSystemMessage(groupId, `${displayName(user)} left`);
  redirect("/chat");
}

// ── Messages ───────────────────────────────────────────────────────────────

const sendSchema = z.object({
  groupId: id,
  body: z.string().trim().min(1).max(4000),
  replyToId: id.optional(),
});

/**
 * Sends a text message. A message starting with "@ai" also asks the AI
 * assistant, which replies in the group using the recent conversation as context.
 */
export async function sendMessage(input: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const { groupId, body, replyToId } = sendSchema.parse(input);
    await assertCanPost(groupId, user.id);
    if (replyToId) {
      const parent = await db.chatMessage.findFirst({ where: { id: replyToId, groupId }, select: { id: true } });
      if (!parent) throw new UserFacingError("The message you replied to no longer exists.");
    }
    const msg = await db.chatMessage.create({
      data: { groupId, senderId: user.id, body, replyToId, youtubeId: findYouTubeId(body) },
    });
    await db.chatGroup.update({ where: { id: groupId }, data: { lastMessageAt: msg.createdAt } });

    if (/^@ai\b/i.test(body)) await answerWithAi(groupId, msg.id, user.id, user.role);
    return { id: msg.id };
  });
}

async function answerWithAi(groupId: string, questionId: string, userId: string, role: string) {
  if (!isAiEnabled()) {
    await db.chatMessage.create({ data: { groupId, isAi: true, replyToId: questionId, body: "The AI assistant isn't switched on for this site yet." } });
    return;
  }
  await consumeAiQuota(userId, role);
  const recent = await db.chatMessage.findMany({
    where: { groupId, deletedAt: null, type: { in: ["TEXT", "SYSTEM"] } },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: { body: true, isAi: true, sender: { select: { name: true } } },
  });
  const transcript = recent
    .reverse()
    .map((m) => `${m.isAi ? "AI assistant" : (m.sender?.name ?? "System")}: ${m.body ?? ""}`)
    .join("\n");
  const reply = await getAnthropic().messages.create({
    model: AI_MODEL,
    max_tokens: 900,
    system: `${TUTOR_SYSTEM_PROMPT}\nYou are replying inside a group chat. Keep it short and conversational (a few sentences or a short list).`,
    messages: [{ role: "user", content: `Recent group conversation:\n${transcript}\n\nReply to the last message that mentions @ai.` }],
  });
  await db.chatMessage.create({ data: { groupId, isAi: true, replyToId: questionId, body: textOf(reply) || "Sorry, I couldn't come up with an answer." } });
  await db.chatGroup.update({ where: { id: groupId }, data: { lastMessageAt: new Date() } });
}

async function ownMessageOrAdmin(messageId: string, userId: string) {
  const msg = await db.chatMessage.findUnique({ where: { id: id.parse(messageId) }, select: { id: true, groupId: true, senderId: true, attachmentKey: true } });
  if (!msg) throw new UserFacingError("Message not found.");
  const m = await assertMember(msg.groupId, userId);
  return { msg, isAdmin: isGroupAdmin(m.role), isOwn: msg.senderId === userId };
}

export async function editMessage(messageId: string, body: string) {
  return runAction(async () => {
    const user = await assertUser();
    const { msg, isOwn } = await ownMessageOrAdmin(messageId, user.id);
    if (!isOwn) throw new UserFacingError("You can only edit your own messages.");
    const text = z.string().trim().min(1).max(4000).parse(body);
    await db.chatMessage.update({ where: { id: msg.id }, data: { body: text, editedAt: new Date(), youtubeId: findYouTubeId(text) } });
  });
}

export async function deleteMessage(messageId: string) {
  return runAction(async () => {
    const user = await assertUser();
    const { msg, isOwn, isAdmin } = await ownMessageOrAdmin(messageId, user.id);
    if (!isOwn && !isAdmin) throw new UserFacingError("You can only delete your own messages.");
    await db.chatMessage.update({
      where: { id: msg.id },
      data: { deletedAt: new Date(), body: null, attachmentUrl: null, attachmentName: null, youtubeId: null, pinnedAt: null },
    });
    if (msg.attachmentKey) {
      const { UTApi } = await import("uploadthing/server");
      await new UTApi().deleteFiles(msg.attachmentKey).catch(() => {});
    }
  });
}

export async function togglePin(messageId: string) {
  return runAction(async () => {
    const user = await assertUser();
    const { msg, isAdmin } = await ownMessageOrAdmin(messageId, user.id);
    if (!isAdmin) throw new UserFacingError("Only group admins can pin messages.");
    const current = await db.chatMessage.findUniqueOrThrow({ where: { id: msg.id }, select: { pinnedAt: true } });
    await db.chatMessage.update({ where: { id: msg.id }, data: { pinnedAt: current.pinnedAt ? null : new Date() } });
  });
}

export async function toggleReaction(messageId: string, emoji: string) {
  return runAction(async () => {
    const user = await assertUser();
    if (!ALLOWED_REACTIONS.includes(emoji)) throw new UserFacingError("Unknown reaction.");
    const msg = await db.chatMessage.findUnique({ where: { id: id.parse(messageId) }, select: { groupId: true } });
    if (!msg) throw new UserFacingError("Message not found.");
    await assertMember(msg.groupId, user.id);
    const existing = await db.chatReaction.findUnique({ where: { messageId_userId_emoji: { messageId, userId: user.id, emoji } } });
    if (existing) await db.chatReaction.delete({ where: { id: existing.id } });
    else await db.chatReaction.create({ data: { messageId, userId: user.id, emoji } });
  });
}

// ── Polls ──────────────────────────────────────────────────────────────────

export async function createPoll(input: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const data = z
      .object({
        groupId: id,
        question: z.string().trim().min(2, "Write a question").max(300),
        options: z.array(z.string().trim().max(100)).transform((o) => o.filter(Boolean)).pipe(z.array(z.string()).min(2, "Add at least 2 options").max(12)),
        allowMultiple: z.boolean(),
      })
      .parse(input);
    await assertCanPost(data.groupId, user.id);
    await db.chatMessage.create({
      data: {
        groupId: data.groupId,
        senderId: user.id,
        type: "POLL",
        body: data.question,
        poll: { create: { question: data.question, options: data.options, allowMultiple: data.allowMultiple } },
      },
    });
    await db.chatGroup.update({ where: { id: data.groupId }, data: { lastMessageAt: new Date() } });
  });
}

export async function votePoll(pollId: string, optionIndex: number) {
  return runAction(async () => {
    const user = await assertUser();
    const poll = await db.chatPoll.findUnique({ where: { id: id.parse(pollId) }, include: { message: { select: { groupId: true } } } });
    if (!poll) throw new UserFacingError("Poll not found.");
    if (poll.closedAt) throw new UserFacingError("This poll is closed.");
    await assertMember(poll.message.groupId, user.id);
    const index = z.number().int().min(0).max(poll.options.length - 1).parse(optionIndex);
    const existing = await db.chatPollVote.findUnique({ where: { pollId_userId_optionIndex: { pollId, userId: user.id, optionIndex: index } } });
    await db.$transaction(async (tx) => {
      if (existing) {
        await tx.chatPollVote.delete({ where: { id: existing.id } });
        return;
      }
      if (!poll.allowMultiple) await tx.chatPollVote.deleteMany({ where: { pollId, userId: user.id } });
      await tx.chatPollVote.create({ data: { pollId, userId: user.id, optionIndex: index } });
    });
  });
}

export async function closePoll(pollId: string) {
  return runAction(async () => {
    const user = await assertUser();
    const poll = await db.chatPoll.findUnique({ where: { id: id.parse(pollId) }, include: { message: { select: { groupId: true, senderId: true } } } });
    if (!poll) throw new UserFacingError("Poll not found.");
    const m = await assertMember(poll.message.groupId, user.id);
    if (poll.message.senderId !== user.id && !isGroupAdmin(m.role)) throw new UserFacingError("Only the poll's creator or an admin can close it.");
    await db.chatPoll.update({ where: { id: pollId }, data: { closedAt: new Date() } });
  });
}

export async function searchMessages(groupId: string, q: string) {
  return runAction(async () => {
    const user = await assertUser();
    await assertMember(id.parse(groupId), user.id);
    const term = z.string().trim().min(2).max(100).parse(q);
    const rows = await db.chatMessage.findMany({
      where: { groupId, deletedAt: null, body: { contains: term, mode: "insensitive" } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, body: true, createdAt: true, isAi: true, sender: { select: { name: true } } },
    });
    return rows.map((r) => ({ id: r.id, body: r.body ?? "", createdAt: r.createdAt.toISOString(), name: r.isAi ? "AI assistant" : (r.sender?.name ?? "") }));
  });
}
