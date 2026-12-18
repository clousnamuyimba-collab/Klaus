import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { upsertUserFromClerk } from "@/lib/auth/sync-user";

/**
 * Keeps our User table in sync with Clerk.
 * Clerk dashboard → Webhooks → endpoint: https://<domain>/api/webhooks/clerk
 * Events: user.created, user.updated, user.deleted
 */
export async function POST(req: NextRequest) {
  let evt;
  try {
    evt = await verifyWebhook(req, { signingSecret: process.env.CLERK_WEBHOOK_SIGNING_SECRET });
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  // Idempotency: Svix may deliver the same event more than once.
  const eventId = req.headers.get("svix-id");
  if (eventId) {
    const seen = await db.webhookEvent.findUnique({ where: { id: eventId } });
    if (seen) return new Response("Already processed", { status: 200 });
  }

  switch (evt.type) {
    case "user.created":
    case "user.updated": {
      const u = evt.data;
      const email =
        u.email_addresses.find((e) => e.id === u.primary_email_address_id)?.email_address ??
        u.email_addresses[0]?.email_address;
      if (!email) break;
      await upsertUserFromClerk({
        clerkId: u.id,
        email,
        firstName: u.first_name,
        lastName: u.last_name,
        imageUrl: u.image_url,
        publicRole: u.public_metadata?.role,
      });
      break;
    }
    case "user.deleted": {
      if (!evt.data.id) break;
      // Users with payment history are suspended rather than deleted, to keep financial records intact.
      const user = await db.user.findUnique({
        where: { clerkId: evt.data.id },
        select: { id: true, _count: { select: { payments: true, coursesTaught: true } } },
      });
      if (!user) break;
      if (user._count.payments > 0 || user._count.coursesTaught > 0) {
        await db.user.update({
          where: { id: user.id },
          data: { isSuspended: true, email: `deleted+${user.id}@deleted.invalid`, name: "Deleted user", imageUrl: null },
        });
      } else {
        await db.user.delete({ where: { id: user.id } });
      }
      break;
    }
  }

  if (eventId) {
    await db.webhookEvent.create({ data: { id: eventId, provider: "clerk", type: evt.type } });
  }
  return new Response("OK", { status: 200 });
}
