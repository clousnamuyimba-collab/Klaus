export {};

type AppRole = "STUDENT" | "INSTRUCTOR" | "ADMIN";

declare global {
  /**
   * Clerk session token claims. In the Clerk dashboard → Sessions →
   * "Customize session token", add:  { "metadata": "{{user.public_metadata}}" }
   * so the user's role is available in proxy.ts without a database call.
   */
  interface CustomJwtSessionClaims {
    metadata?: { role?: AppRole };
  }

  interface UserPublicMetadata {
    role?: AppRole;
  }
}
