import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Currencies with no minor unit: amounts are stored as whole units. */
const ZERO_DECIMAL_CURRENCIES = new Set(["UGX", "RWF", "JPY", "KRW", "XAF", "XOF", "BIF", "GNF"]);

export function toMajorUnits(amount: number, currency: string) {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? amount : amount / 100;
}

/** Format a stored integer amount, e.g. (4999, "USD") → "$49.99", (150000, "UGX") → "UGX 150,000". */
export function formatPrice(amount: number, currency: string) {
  if (amount === 0) return "Free";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: currency === "USD" ? "symbol" : "code",
    maximumFractionDigits: ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2,
  }).format(toMajorUnits(amount, currency));
}

/** 5400 → "1h 30m", 600 → "10m", 45 → "1m". */
export function formatDuration(totalSeconds: number) {
  const minutes = Math.max(1, Math.round(totalSeconds / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** 95 → "1:35", 3725 → "1:02:05" (for lesson lengths). */
export function formatTimestamp(totalSeconds: number) {
  const s = Math.floor(totalSeconds % 60);
  const m = Math.floor((totalSeconds / 60) % 60);
  const h = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatCount(n: number) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function absoluteUrl(path = "/") {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return new URL(path, base).toString();
}

/** Inverse of toMajorUnits: "49.99" USD → 4999; "150000" UGX → 150000. */
export function toMinorUnits(major: number, currency: string) {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? Math.round(major) : Math.round(major * 100);
}

export const SUPPORTED_CURRENCIES = ["USD", "UGX", "KES", "TZS", "RWF", "NGN", "GHS", "ZAR", "EUR", "GBP"] as const;

/** The date `days` days before now. */
export function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000);
}
