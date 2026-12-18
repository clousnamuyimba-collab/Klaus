import { z } from "zod";

/**
 * Validates environment variables at server start-up (see instrumentation.ts),
 * so a missing secret fails the deploy loudly instead of breaking a page later.
 * Payment, video and upload providers are optional: features whose keys are
 * missing are switched off and reported as warnings.
 */
const required = z.object({
  DATABASE_URL: z.string().url().startsWith("postgres", "DATABASE_URL must be a PostgreSQL URL"),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().startsWith("pk_"),
  CLERK_SECRET_KEY: z.string().startsWith("sk_"),
  CLERK_WEBHOOK_SIGNING_SECRET: z.string().min(1),
});

const OPTIONAL_GROUPS: Record<string, string[]> = {
  "Video (Mux)": ["MUX_TOKEN_ID", "MUX_TOKEN_SECRET", "MUX_WEBHOOK_SECRET"],
  "File uploads (UploadThing)": ["UPLOADTHING_TOKEN"],
  "Card payments (Stripe)": ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  "Mobile Money (Flutterwave)": ["FLUTTERWAVE_SECRET_KEY", "FLUTTERWAVE_WEBHOOK_HASH"],
  "Live classes (LiveKit)": ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"],
  "AI assistant (Anthropic)": ["ANTHROPIC_API_KEY"],
};

export function validateEnv(env: NodeJS.ProcessEnv = process.env) {
  const result = required.safeParse(env);
  const errors = result.success ? [] : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);

  const warnings: string[] = [];
  for (const [feature, keys] of Object.entries(OPTIONAL_GROUPS)) {
    const missing = keys.filter((k) => !env[k]);
    if (missing.length === keys.length) warnings.push(`${feature} is disabled (no keys set).`);
    else if (missing.length) errors.push(`${feature} is partly configured. Missing: ${missing.join(", ")}`);
  }
  if (env.NODE_ENV === "production" && env.NEXT_PUBLIC_APP_URL?.startsWith("http://")) {
    warnings.push("NEXT_PUBLIC_APP_URL uses http:// in production. Use https://.");
  }
  if (env.STRIPE_SECRET_KEY?.startsWith("sk_test_") && env.NODE_ENV === "production") {
    warnings.push("Stripe is in test mode.");
  }
  return { errors, warnings };
}
