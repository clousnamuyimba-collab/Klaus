import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { hasRole } from "@/lib/auth/roles";

/**
 * First line of defence for routing. Every page, server action and API route
 * still checks permissions itself (see src/lib/auth/rbac.ts), because the
 * role in the session token can be a few seconds stale after a change.
 */
const isSignedInRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/learn(.*)",
  "/checkout(.*)",
  "/live(.*)",
  "/meet(.*)",
  "/chat(.*)",
  "/join(.*)",
  "/exams(.*)",
  "/assistant(.*)",
]);
const isInstructorRoute = createRouteMatcher(["/studio(.*)"]);
const isAdminRoute = createRouteMatcher(["/admin(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  const needsInstructor = isInstructorRoute(req);
  const needsAdmin = isAdminRoute(req);
  if (!isSignedInRoute(req) && !needsInstructor && !needsAdmin) return;

  const { userId, sessionClaims, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn({ returnBackUrl: req.url });

  const role = sessionClaims?.metadata?.role;
  if ((needsAdmin && !hasRole(role, "ADMIN")) || (needsInstructor && !hasRole(role, "INSTRUCTOR"))) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
