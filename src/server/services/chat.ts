import "server-only";
import { db } from "@/lib/db";
import { UserFacingError } from "@/server/actions/result";

export async function getMembership(groupId: string, userId: string) {
  return db.chatMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    include: { group: { select: { id: true, name: true, onlyAdminsCanPost: true } } },
  });
}

export async function assertMember(groupId: string, userId: string) {
  const m = await getMembership(groupId, userId);
  if (!m) throw new UserFacingError("You're not a member of this group.");
  return m;
}

export function isGroupAdmin(role: string) {
  return role === "OWNER" || role === "ADMIN";
}

export async function assertCanPost(groupId: string, userId: string) {
  const m = await assertMember(groupId, userId);
  if (m.group.onlyAdminsCanPost && !isGroupAdmin(m.role)) throw new UserFacingError("Only admins can send messages in this group.");
  return m;
}

/** A system line in the chat ("Amina joined", "Poll closed"…). */
export async function postSystemMessage(groupId: string, body: string) {
  await db.$transaction([
    db.chatMessage.create({ data: { groupId, type: "SYSTEM", body } }),
    db.chatGroup.update({ where: { id: groupId }, data: { lastMessageAt: new Date() } }),
  ]);
}

const MESSAGE_SELECT = {
  id: true,
  type: true,
  body: true,
  attachmentUrl: true,
  attachmentName: true,
  attachmentMime: true,
  attachmentSize: true,
  youtubeId: true,
  isAi: true,
  pinnedAt: true,
  editedAt: true,
  deletedAt: true,
  createdAt: true,
  senderId: true,
  sender: { select: { name: true, imageUrl: true } },
  replyTo: { select: { id: true, body: true, type: true, deletedAt: true, sender: { select: { name: true } }, isAi: true } },
  reactions: { select: { emoji: true, userId: true } },
  poll: { select: { id: true, question: true, options: true, allowMultiple: true, closedAt: true, votes: { select: { userId: true, optionIndex: true } } } },
} as const;

/** Latest messages (or those before a cursor), shaped for the client. */
export async function loadMessages(groupId: string, viewerId: string, before?: Date, take = 60) {
  const rows = await db.chatMessage.findMany({
    where: { groupId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" },
    take,
    select: MESSAGE_SELECT,
  });
  return rows.reverse().map((m) => {
    const deleted = !!m.deletedAt;
    const reactions = new Map<string, { emoji: string; count: number; mine: boolean }>();
    for (const r of m.reactions) {
      const e = reactions.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
      e.count++;
      if (r.userId === viewerId) e.mine = true;
      reactions.set(r.emoji, e);
    }
    return {
      id: m.id,
      type: m.type,
      body: deleted ? null : m.body,
      attachment:
        !deleted && m.attachmentUrl
          ? { url: m.attachmentUrl, name: m.attachmentName, mime: m.attachmentMime, size: m.attachmentSize }
          : null,
      youtubeId: deleted ? null : m.youtubeId,
      isAi: m.isAi,
      pinned: !!m.pinnedAt,
      edited: !!m.editedAt,
      deleted,
      createdAt: m.createdAt.toISOString(),
      senderId: m.senderId,
      senderName: m.isAi ? "AI assistant" : (m.sender?.name ?? null),
      senderImage: m.sender?.imageUrl ?? null,
      mine: m.senderId === viewerId,
      replyTo: m.replyTo
        ? {
            id: m.replyTo.id,
            name: m.replyTo.isAi ? "AI assistant" : (m.replyTo.sender?.name ?? "Someone"),
            preview: m.replyTo.deletedAt ? "Message deleted" : (m.replyTo.body?.slice(0, 120) ?? `[${m.replyTo.type.toLowerCase()}]`),
          }
        : null,
      reactions: [...reactions.values()],
      poll: m.poll
        ? {
            id: m.poll.id,
            question: m.poll.question,
            allowMultiple: m.poll.allowMultiple,
            closed: !!m.poll.closedAt,
            totalVoters: new Set(m.poll.votes.map((v) => v.userId)).size,
            options: m.poll.options.map((text, i) => ({
              text,
              votes: m.poll!.votes.filter((v) => v.optionIndex === i).length,
              mine: m.poll!.votes.some((v) => v.optionIndex === i && v.userId === viewerId),
            })),
          }
        : null,
    };
  });
}

export type ChatMessageView = Awaited<ReturnType<typeof loadMessages>>[number];
