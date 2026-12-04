import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import Discord from "next-auth/providers/discord";
import Twitter from "next-auth/providers/twitter";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcryptjs";
import { SiweMessage } from "siwe";
import { verifySiweMessage } from "viem/siwe";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { authConfig } from "@/lib/auth.config";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import type { Provider } from "next-auth/providers";

/**
 * PotLuck authentication.
 * Supported sign-in methods:
 *  - Email + password
 *  - GitHub OAuth
 *  - Discord OAuth
 *  - X (Twitter) OAuth
 *  - Web3 wallet via Sign-In With Ethereum (SIWE)
 *
 * Sessions are JWT-based so credentials logins work alongside the
 * Prisma adapter (which stores linked OAuth accounts).
 */

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const providers: Provider[] = [
  Credentials({
    id: "credentials",
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email = String(credentials?.email ?? "").trim().toLowerCase();
      const password = String(credentials?.password ?? "");
      if (!email || !password) return null;

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user?.hashedPassword) return null;
      if (user.status !== "ACTIVE") return null; // suspended/banned

      const valid = await compare(password, user.hashedPassword);
      if (!valid) return null;
      return { id: user.id, email: user.email, name: user.name, image: user.image };
    },
  }),

  Credentials({
    id: "wallet",
    name: "Web3 wallet",
    credentials: {
      address: { label: "Address" },
      nonce: { label: "Nonce" },
      signature: { label: "Signature" },
      message: { label: "Message" },
    },
    async authorize(credentials) {
      const address = String(credentials?.address ?? "").toLowerCase();
      const nonce = String(credentials?.nonce ?? "");
      const signature = String(credentials?.signature ?? "0x");
      const rawMessage = String(credentials?.message ?? "");
      if (!/^0x[a-f0-9]{40}$/.test(address) || !nonce || rawMessage.length < 20) return null;

      // 1. Consume the one-time nonce (single use, 10 minute TTL)
      const stored = await redis.get(`siwe:${nonce}`);
      if (!stored || stored !== address) return null;
      await redis.del(`siwe:${nonce}`);

      // 2. Parse and structurally validate the SIWE message
      let siwe: SiweMessage;
      try {
        siwe = new SiweMessage(rawMessage);
      } catch {
        return null;
      }
      if (siwe.address.toLowerCase() !== address || siwe.nonce !== nonce) return null;
      if (siwe.expirationTime && new Date(siwe.expirationTime) < new Date()) return null;
      if (siwe.issuedAt && new Date(siwe.issuedAt) < new Date(Date.now() - 15 * 60_000)) return null;

      // 3. Cryptographic signature verification (domain + nonce + address)
      try {
        const appUrl =
          process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
        const rpcClient = createPublicClient({
          chain: base,
          transport: http(process.env.NEXT_PUBLIC_BASE_RPC_URL || "https://mainnet.base.org"),
        });
        const valid = await verifySiweMessage(rpcClient, {
          message: rawMessage,
          domain: new URL(appUrl).host,
          nonce,
          signature: signature as `0x${string}`,
        });
        if (!valid) return null;
      } catch {
        return null;
      }

      // 4. Find or create the wallet user
      let user = await prisma.user.findUnique({ where: { walletAddress: address } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            email: `${address}@wallet.potluck.app`,
            name: `Player ${address.slice(0, 6)}`,
            walletAddress: address,
            emailVerified: new Date(),
          },
        });
      }
      if (user.status !== "ACTIVE") return null;
      return { id: user.id, email: user.email, name: user.name, image: user.image };
    },
  }),

  ...(process.env.GITHUB_CLIENT_ID
    ? [GitHub({ clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET })]
    : []),
  ...(process.env.DISCORD_CLIENT_ID
    ? [Discord({ clientId: process.env.DISCORD_CLIENT_ID, clientSecret: process.env.DISCORD_CLIENT_SECRET })]
    : []),
  ...(process.env.TWITTER_CLIENT_ID
    ? [Twitter({ clientId: process.env.TWITTER_CLIENT_ID, clientSecret: process.env.TWITTER_CLIENT_SECRET })]
    : []),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      // Block suspended/banned accounts at the door
      if (user?.id) {
        const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
        if (dbUser && dbUser.status !== "ACTIVE") return false;
      }
      return true;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
        if (dbUser) {
          // Bootstrap admin: env-listed emails or the very first account
          const shouldBeAdmin =
            (user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())) ||
            (await prisma.user.count()) <= 1;
          if (shouldBeAdmin && dbUser.role !== "ADMIN") {
            await prisma.user.update({ where: { id: dbUser.id }, data: { role: "ADMIN" } });
            dbUser.role = "ADMIN";
          }
          token.id = dbUser.id;
          token.role = dbUser.role;
          token.status = dbUser.status;
          token.walletAddress = dbUser.walletAddress;
          token.picture = dbUser.image ?? token.picture;
        }
      }
      // allow client-side profile updates
      if (trigger === "update" && session) {
        token.name = (session as { name?: string }).name ?? token.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as "USER" | "VENUE_OWNER" | "ADMIN") ?? "USER";
        session.user.status = (token.status as "ACTIVE" | "SUSPENDED" | "BANNED") ?? "ACTIVE";
        session.user.walletAddress = (token.walletAddress as string) ?? null;
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      // OAuth sign-ups land here; upgrade env-listed admins
      if (user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())) {
        await prisma.user.update({ where: { id: user.id! }, data: { role: "ADMIN" } });
      }
    },
  },
});
