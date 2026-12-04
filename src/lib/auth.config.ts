import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe auth config shared by middleware.
 * No database imports here: middleware runs on the edge runtime.
 */
export const authConfig = {
  pages: {
    signIn: "/sign-in",
  },
  session: { strategy: "jwt" as const },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = Boolean(auth?.user);
      const isDashboard = nextUrl.pathname.startsWith("/dashboard");
      const isAdmin = nextUrl.pathname.startsWith("/admin");
      if (isAdmin || isDashboard) {
        if (isLoggedIn) return true;
        return false; // redirect to sign-in automatically
      }
      return true;
    },
  },
  providers: [], // providers only in the full auth.ts (node runtime)
} satisfies NextAuthConfig;
