import { describe, expect, it } from "vitest";
import { countByDay, dropOffCurve, splitRevenue } from "@/lib/analytics";
import { generateVerificationCode, normalizeVerificationCode } from "@/lib/certificates/code";
import { formatDuration, formatPrice, slugify, toMajorUnits, toMinorUnits } from "@/lib/utils";
import { parseCatalogFilters } from "@/lib/validations/catalog";
import { hasRole } from "@/lib/auth/roles";
import { publishChecklist } from "@/lib/validations/studio";
import { validateEnv } from "@/lib/env";
import { createHmac } from "node:crypto";

describe("money", () => {
  it("formats USD with cents and UGX without", () => {
    expect(formatPrice(4999, "USD")).toBe("$49.99");
    expect(formatPrice(150000, "UGX")).toMatch(/UGX\s?150,000/);
    expect(formatPrice(0, "USD")).toBe("Free");
  });
  it("round-trips minor units", () => {
    expect(toMinorUnits(49.99, "USD")).toBe(4999);
    expect(toMinorUnits(150000, "UGX")).toBe(150000);
    expect(toMajorUnits(4999, "USD")).toBe(49.99);
  });
  it("splits revenue in basis points without losing a cent", () => {
    expect(splitRevenue(4999, 7000)).toEqual({ instructorEarning: 3499, platformFee: 1500 });
    expect(splitRevenue(100, 20_000)).toEqual({ instructorEarning: 100, platformFee: 0 });
  });
});

describe("certificate codes", () => {
  it("generates readable, valid codes", () => {
    const code = generateVerificationCode();
    expect(code).toMatch(/^HT-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(normalizeVerificationCode(code)).toBe(code);
  });
  it("normalises user input and rejects junk", () => {
    expect(normalizeVerificationCode("lh 7k3q 9xwd 2m4p")).toBe("LH-7K3Q-9XWD-2M4P");
    expect(normalizeVerificationCode("LH-0000-1111-IIII")).toBeNull();
    expect(normalizeVerificationCode("hello")).toBeNull();
  });
});

describe("analytics", () => {
  it("builds a drop-off curve", () => {
    const curve = dropOffCurve([100, 50, 10, 95], 100, 25);
    expect(curve).toEqual([
      { percent: 0, viewers: 100 },
      { percent: 25, viewers: 75 },
      { percent: 50, viewers: 75 },
      { percent: 75, viewers: 50 },
      { percent: 100, viewers: 25 },
    ]);
  });
  it("zero-fills daily counts", () => {
    const now = new Date("2026-03-10T12:00:00Z");
    const days = countByDay([new Date("2026-03-10T01:00:00Z"), new Date("2026-03-08T23:00:00Z"), new Date("2026-01-01")], 3, now);
    expect(days).toEqual([
      { date: "2026-03-08", count: 1 },
      { date: "2026-03-09", count: 0 },
      { date: "2026-03-10", count: 1 },
    ]);
  });
});

describe("catalog filters", () => {
  it("parses repeated and comma-separated params, dropping junk", () => {
    const f = parseCatalogFilters({ level: ["BEGINNER", "EXPERT"], duration: "short,long", rating: "4.5", page: "abc", sort: "nope", q: "  python  " });
    expect(f.level).toEqual(["BEGINNER"]);
    expect(f.duration).toEqual(["short", "long"]);
    expect(f.rating).toBe(4.5);
    expect(f.page).toBe(1);
    expect(f.sort).toBeUndefined();
    expect(f.q).toBe("python");
  });
  it("only accepts listed rating thresholds", () => {
    expect(parseCatalogFilters({ rating: "2" }).rating).toBeUndefined();
  });
});

describe("roles", () => {
  it("is hierarchical", () => {
    expect(hasRole("ADMIN", "INSTRUCTOR")).toBe(true);
    expect(hasRole("INSTRUCTOR", "ADMIN")).toBe(false);
    expect(hasRole(undefined, "STUDENT")).toBe(true);
    expect(hasRole(undefined, "INSTRUCTOR")).toBe(false);
  });
});

describe("publish checklist", () => {
  it("requires a ready video for every published video lesson", () => {
    const base = { title: "A great course", subtitle: "Sub", description: "x".repeat(120), categoryId: "c" };
    const blocked = publishChecklist({ ...base, modules: [{ isPublished: true, lessons: [{ isPublished: true, type: "VIDEO", videoReady: false }] }] });
    expect(blocked.every((c) => c.done)).toBe(false);
    const ready = publishChecklist({ ...base, modules: [{ isPublished: true, lessons: [{ isPublished: true, type: "VIDEO", videoReady: true }] }] });
    expect(ready.every((c) => c.done)).toBe(true);
  });
});

describe("helpers", () => {
  it("slugifies titles", () => {
    expect(slugify("Python for Data Analysis — 2nd Édition!")).toBe("python-for-data-analysis-2nd-edition");
  });
  it("formats durations", () => {
    expect(formatDuration(5400)).toBe("1h 30m");
    expect(formatDuration(600)).toBe("10m");
  });
});

describe("environment validation", () => {
  const base = {
    DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    NEXT_PUBLIC_APP_URL: "https://learn.example.com",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
    CLERK_SECRET_KEY: "sk_test_x",
    CLERK_WEBHOOK_SIGNING_SECRET: "whsec_x",
    NODE_ENV: "production",
  } as NodeJS.ProcessEnv;
  it("accepts the minimum config and warns about disabled features", () => {
    const r = validateEnv(base);
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
  it("flags half-configured providers", () => {
    expect(validateEnv({ ...base, STRIPE_SECRET_KEY: "sk_live_x" }).errors[0]).toMatch(/Stripe/);
  });
});

describe("flutterwave webhook verification", async () => {
  process.env.FLUTTERWAVE_WEBHOOK_HASH = "my-secret";
  const { verifyFlutterwaveWebhook } = await import("@/lib/payments/flutterwave");
  const body = JSON.stringify({ event: "charge.completed" });
  it("accepts the v3 verif-hash header", () => {
    expect(verifyFlutterwaveWebhook(body, new Headers({ "verif-hash": "my-secret" }))).toBe(true);
    expect(verifyFlutterwaveWebhook(body, new Headers({ "verif-hash": "wrong" }))).toBe(false);
  });
  it("accepts a v4 HMAC signature and rejects tampered bodies", () => {
    const sig = createHmac("sha256", "my-secret").update(body).digest("base64");
    expect(verifyFlutterwaveWebhook(body, new Headers({ "flutterwave-signature": sig }))).toBe(true);
    expect(verifyFlutterwaveWebhook(body + " ", new Headers({ "flutterwave-signature": sig }))).toBe(false);
  });
  it("rejects requests with no header", () => {
    expect(verifyFlutterwaveWebhook(body, new Headers())).toBe(false);
  });
});
