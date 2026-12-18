import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Minimal Flutterwave v3 client (Standard hosted checkout). Supports MTN and
 * Airtel Mobile Money in Uganda, M-Pesa, cards, bank transfer and USSD,
 * depending on the currency.
 */
const BASE = "https://api.flutterwave.com/v3";

export function isFlutterwaveEnabled() {
  return Boolean(process.env.FLUTTERWAVE_SECRET_KEY);
}

async function flw<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { status?: string; message?: string; data?: unknown } | null;
  if (!res.ok || body?.status !== "success") {
    throw new Error(`Flutterwave ${path} failed: ${body?.message ?? res.statusText}`);
  }
  return body.data as T;
}

/** Which payment methods to offer for a currency. */
export function paymentOptionsFor(currency: string) {
  switch (currency) {
    case "UGX":
      return "mobilemoneyuganda,card";
    case "KES":
      return "mpesa,card";
    case "RWF":
      return "mobilemoneyrwanda,card";
    case "TZS":
      return "mobilemoneytanzania,card";
    case "GHS":
      return "mobilemoneyghana,card";
    case "NGN":
      return "card,banktransfer,ussd";
    default:
      return "card";
  }
}

export async function createFlutterwavePayment(params: {
  txRef: string;
  amountMajor: number;
  currency: string;
  redirectUrl: string;
  customer: { email: string; name?: string | null; phone?: string | null };
  title: string;
  description: string;
  meta?: Record<string, string>;
}) {
  const data = await flw<{ link: string }>("/payments", {
    method: "POST",
    body: JSON.stringify({
      tx_ref: params.txRef,
      amount: params.amountMajor,
      currency: params.currency,
      redirect_url: params.redirectUrl,
      payment_options: paymentOptionsFor(params.currency),
      customer: { email: params.customer.email, name: params.customer.name ?? undefined, phonenumber: params.customer.phone ?? undefined },
      customizations: { title: params.title, description: params.description },
      meta: params.meta,
    }),
  });
  return data.link;
}

export type FlutterwaveTransaction = {
  id: number;
  tx_ref: string;
  status: "successful" | "failed" | "pending" | string;
  amount: number;
  charged_amount: number;
  currency: string;
  payment_type?: string;
  customer?: { phone_number?: string | null; email?: string };
};

/** Always re-verify with Flutterwave before giving value — never trust a redirect or webhook payload alone. */
export async function verifyFlutterwaveTransaction(txRef: string) {
  return flw<FlutterwaveTransaction>(`/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`);
}

/**
 * Webhook authenticity. v4 accounts send an HMAC signature of the raw body;
 * v3 accounts send the secret hash itself in `verif-hash`.
 */
export function verifyFlutterwaveWebhook(rawBody: string, headers: Headers) {
  const secret = process.env.FLUTTERWAVE_WEBHOOK_HASH;
  if (!secret) return false;
  const safeEqual = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

  const signature = headers.get("flutterwave-signature");
  if (signature) {
    const expected = createHmac("sha256", secret).update(rawBody).digest();
    return safeEqual(Buffer.from(signature, "base64"), expected);
  }
  const verifHash = headers.get("verif-hash");
  return !!verifHash && safeEqual(Buffer.from(verifHash), Buffer.from(secret));
}

/** Maps Flutterwave's payment_type to our PaymentMethod enum. */
export function methodFromFlutterwave(paymentType?: string) {
  const t = paymentType?.toLowerCase() ?? "";
  if (t.includes("mobilemoney") || t.includes("mpesa")) return "MOBILE_MONEY" as const;
  if (t.includes("card")) return "CARD" as const;
  if (t.includes("bank")) return "BANK_TRANSFER" as const;
  if (t.includes("ussd")) return "USSD" as const;
  return "OTHER" as const;
}
