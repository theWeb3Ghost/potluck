import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "USER" | "VENUE_OWNER" | "ADMIN";
      status: "ACTIVE" | "SUSPENDED" | "BANNED";
      walletAddress: string | null;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    status?: string;
    walletAddress?: string | null;
  }
}
