export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { validateEnv } = await import("./lib/env");
  const { errors, warnings } = validateEnv();
  for (const w of warnings) console.warn(`[env] ${w}`);
  if (errors.length) {
    const message = `Invalid environment configuration:\n  - ${errors.join("\n  - ")}`;
    // Refuse to start in production; in development, just shout.
    if (process.env.NODE_ENV === "production" && process.env.SKIP_ENV_VALIDATION !== "1") throw new Error(message);
    console.error(`[env] ${message}`);
  }
}
