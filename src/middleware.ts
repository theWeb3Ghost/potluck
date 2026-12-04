import { authConfig } from "@/lib/auth.config";
import NextAuth from "next-auth";

/**
 * Edge middleware: session gate for /dashboard and /admin.
 * Role checks happen again server-side in the admin layout (DB-backed),
 * so a stolen token alone cannot reach admin data.
 */
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isAdmin = req.nextUrl.pathname.startsWith("/admin");
  const isDashboard = req.nextUrl.pathname.startsWith("/dashboard");
  if ((isAdmin || isDashboard) && !req.auth) {
    const signInUrl = new URL("/sign-in", req.nextUrl.origin);
    signInUrl.searchParams.set("callbackUrl", req.nextUrl.pathname);
    return Response.redirect(signInUrl);
  }
});

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};
