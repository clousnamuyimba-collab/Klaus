import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyFlutterwaveWebhook } from "@/lib/payments/flutterwave";
import { confirmFlutterwavePayment } from "@/server/services/payment-confirmation";

/**
 * Flutterwave dashboard → Settings → Webhooks → https://<domain>/api/webhooks/flutterwave
 * Set a secret hash and copy it into FLUTTERWAVE_WEBHOOK_HASH.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyFlutterwaveWebhook(raw, req.headers)) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  const body = JSON.parse(raw) as { event?: string; type?: string; data?: { id?: number | string; tx_ref?: string; reference?: string } };
  const event = body.event ?? body.type;
  const txRef = body.data?.tx_ref ?? body.data?.reference;
  if (event !== "charge.completed" || !txRef) return NextResponse.json({ received: true });

  const eventId = `flw_${body.data?.id ?? txRef}`;
  if (await db.webhookEvent.findUnique({ where: { id: eventId } })) return NextResponse.json({ received: true });

  try {
    await confirmFlutterwavePayment(txRef);
  } catch (e) {
    console.error("Flutterwave webhook failed", e);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }
  await db.webhookEvent.create({ data: { id: eventId, provider: "flutterwave", type: event } });
  return NextResponse.json({ received: true });
}
