"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customAlphabet, nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, type CurrentUser } from "@/lib/auth/rbac";
import { hasRole } from "@/lib/auth/roles";
import { createJoinToken, isLiveEnabled, liveServerUrl, muteParticipantMic, roomService } from "@/lib/livekit";
import { runAction, UserFacingError } from "./result";

const inviteCode = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);

/** Instructors and admins can host; so can owners/admins of a chat group, for that group. */
async function canHostFor(user: CurrentUser, groupId?: string | null) {
  if (hasRole(user.role, "INSTRUCTOR")) return true;
  if (!groupId) return false;
  const m = await db.chatMember.findUnique({ where: { groupId_userId: { groupId, userId: user.id } }, select: { role: true } });
  return m?.role === "OWNER" || m?.role === "ADMIN";
}

const scheduleSchema = z.object({
  title: z.string().trim().min(3, "Give the class a title").max(120),
  description: z.string().trim().max(2000).optional(),
  startsAt: z.coerce.date(),
  durationMinutes: z.coerce.number().int().min(10).max(600),
  groupId: z.string().optional().transform((v) => v || null),
  isOpen: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  startNow: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).optional(),
});

export async function scheduleLiveClass(_: unknown, formData: FormData): Promise<{ error: string } | undefined> {
  const user = await assertUser();
  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const d = parsed.data;
  if (!(await canHostFor(user, d.groupId))) return { error: "Only instructors and group admins can schedule live classes." };
  if (!d.startNow && d.startsAt.getTime() < Date.now() - 5 * 60_000) return { error: "Pick a time in the future." };

  const session = await db.liveSession.create({
    data: {
      title: d.title,
      description: d.description || null,
      hostId: user.id,
      groupId: d.groupId,
      scheduledAt: d.startNow ? new Date() : d.startsAt,
      durationMinutes: d.durationMinutes,
      isOpen: d.isOpen,
      roomName: `ht_${nanoid(20)}`,
      inviteCode: inviteCode(),
    },
  });

  if (d.groupId) {
    await db.chatMessage.create({
      data: {
        groupId: d.groupId,
        senderId: user.id,
        type: "SYSTEM",
        body: `📅 Live class scheduled: “${d.title}” — ${process.env.NEXT_PUBLIC_APP_URL ?? ""}/meet/${session.inviteCode}`,
      },
    });
    await db.chatGroup.update({ where: { id: d.groupId }, data: { lastMessageAt: new Date() } });
  }
  redirect(d.startNow ? `/meet/${session.inviteCode}` : `/live/${session.inviteCode}`);
}

async function loadSession(code: string) {
  const s = await db.liveSession.findUnique({ where: { inviteCode: z.string().max(40).parse(code) } });
  if (!s) throw new UserFacingError("This class doesn't exist.");
  return s;
}

async function assertHost(code: string) {
  const user = await assertUser();
  const s = await loadSession(code);
  if (s.hostId !== user.id && user.role !== "ADMIN") throw new UserFacingError("Only the host can do that.");
  return { user, session: s };
}

/** Issues a LiveKit token for the class, after checking the user may join. Records attendance. */
export async function joinLiveClass(code: string) {
  return runAction(async () => {
    if (!isLiveEnabled()) throw new UserFacingError("Live classes aren't set up yet (missing LiveKit keys).");
    const user = await assertUser();
    const s = await loadSession(code);
    const isHost = s.hostId === user.id || user.role === "ADMIN";

    if (s.status === "CANCELED") throw new UserFacingError("This class was cancelled.");
    if (s.status === "ENDED") throw new UserFacingError("This class has ended.");
    if (!isHost && !s.isOpen) {
      const member = s.groupId
        ? await db.chatMember.findUnique({ where: { groupId_userId: { groupId: s.groupId, userId: user.id } }, select: { id: true } })
        : null;
      const enrolled = s.courseId
        ? await db.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: s.courseId } }, select: { id: true } })
        : null;
      if (!member && !enrolled) throw new UserFacingError("This class is only for members of its group.");
    }
    if (!isHost && s.status === "SCHEDULED" && s.scheduledAt.getTime() - Date.now() > 15 * 60_000) {
      throw new UserFacingError("You can join from 15 minutes before the start time.");
    }

    if (isHost && s.status === "SCHEDULED") {
      await db.liveSession.update({ where: { id: s.id }, data: { status: "LIVE", startedAt: new Date() } });
    }
    await db.liveAttendance.upsert({
      where: { sessionId_userId: { sessionId: s.id, userId: user.id } },
      create: { sessionId: s.id, userId: user.id },
      update: { lastJoinedAt: new Date(), joinCount: { increment: 1 } },
    });

    const token = await createJoinToken({
      roomName: s.roomName,
      identity: user.id,
      name: user.name ?? user.email.split("@")[0]!,
      isHost,
      avatarUrl: user.imageUrl,
    });
    return { token, serverUrl: liveServerUrl(), isHost };
  });
}

export async function endLiveClass(code: string) {
  return runAction(async () => {
    const { session } = await assertHost(code);
    await db.liveSession.update({ where: { id: session.id }, data: { status: "ENDED", endedAt: new Date() } });
    if (isLiveEnabled()) await roomService().deleteRoom(session.roomName).catch(() => {}); // disconnects everyone
    revalidatePath("/live");
  });
}

export async function cancelLiveClass(code: string) {
  return runAction(async () => {
    const { session } = await assertHost(code);
    if (session.status !== "SCHEDULED") throw new UserFacingError("Only upcoming classes can be cancelled.");
    await db.liveSession.update({ where: { id: session.id }, data: { status: "CANCELED" } });
    revalidatePath("/live");
  });
}

export async function hostMute(code: string, identity: string) {
  return runAction(async () => {
    const { session } = await assertHost(code);
    await muteParticipantMic(session.roomName, z.string().max(64).parse(identity));
  });
}

export async function hostRemove(code: string, identity: string) {
  return runAction(async () => {
    const { session } = await assertHost(code);
    await roomService().removeParticipant(session.roomName, z.string().max(64).parse(identity));
  });
}
