import { clerkMiddleware } from "@clerk/nextjs/server";
import { routeAccess, SIGN_IN_PATH, SIGN_UP_PATH } from "./lib/auth/routes";
import { unauthorizedResponse } from "./lib/auth/unauthorized";

export default clerkMiddleware(
  async (auth, req) => {
    const access = routeAccess(req.nextUrl.pathname);
    if (access === "public") return;

    const { isAuthenticated, redirectToSignIn } = await auth();
    if (isAuthenticated) return;

    if (access === "owner-api") return unauthorizedResponse();
    return redirectToSignIn({ returnBackUrl: req.url });
  },
  { signInUrl: SIGN_IN_PATH, signUpUrl: SIGN_UP_PATH },
);

export const config = {
  matcher: [
    // Skip Next.js internals, static files (unless found in search params), and
    // /embed: the widget iframe on customers' sites needs no auth, so its visitors
    // never get a Clerk handshake redirect. `/embedded` would still match.
    "/((?!_next|embed(?:/|$)|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
    // Clerk's frontend API routes.
    "/__clerk/(.*)",
  ],
};
