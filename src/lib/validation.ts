import { z } from "zod";

/**
 * Zod schemas for every mutating API input.
 * The server NEVER trusts client data - if a field is not validated
 * here, it does not reach the database.
 */

export const emailSchema = z.string().trim().toLowerCase().email().max(320);

export const signUpSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: emailSchema,
  password: z.string().min(10, "Password must be at least 10 characters").max(128),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const orgCreateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(280).optional(),
  type: z.enum(["RESTAURANT", "HOTEL", "BETTING_SHOP", "FRIEND_GROUP", "OTHER"]),
  city: z.string().trim().max(60).optional(),
  country: z.string().trim().max(60).optional(),
});

export const orgUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(280).optional(),
  city: z.string().trim().max(60).optional(),
  country: z.string().trim().max(60).optional(),
});

const futureDate = z.coerce.date().refine((d) => d.getTime() > Date.now() - 60_000, {
  message: "Date must not be in the past",
});

export const gameCreateSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    description: z.string().trim().max(500).optional(),
    type: z.enum(["RAFFLE_ONCHAIN", "RAFFLE_JACKPOT", "PREDICTION"]),
    entryFeeCredits: z.number().int().min(0).max(50_000), // max $500 per entry
    minEntries: z.number().int().min(1).max(100_000),
    maxEntries: z.number().int().min(1).max(1_000_000).optional(),
    winnersCount: z.number().int().min(1).max(100),
    endsAt: futureDate.optional(),
    clientSeed: z.string().trim().max(64).optional(),
    // on-chain
    contractAddress: z
      .string()
      .regex(/^0x[a-fA-F0-9]{40}$/, "Invalid contract address")
      .optional(),
    chainId: z.number().int().optional(),
    // prediction
    question: z.string().trim().max(200).optional(),
    options: z.array(z.string().trim().min(1).max(80)).min(2).max(10).optional(),
    settlesAt: futureDate.optional(),
  })
  .refine((data) => data.type !== "PREDICTION" || (data.question && data.options && data.options.length >= 2), {
    message: "Prediction games need a question and at least 2 options",
  });

export const gameUpdateSchema = z.object({
  title: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  status: z.enum(["DRAFT", "OPEN", "CANCELLED"]).optional(),
  endsAt: futureDate.optional(),
  clientSeed: z.string().trim().max(64).optional(),
});

export const joinGameSchema = z.object({
  txHash: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid transaction hash")
    .optional(),
  walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid wallet address").optional(),
});

export const betSchema = z.object({
  optionId: z.string().cuid(),
  amountCredits: z.number().int().min(10).max(50_000),
});

export const payoutRequestSchema = z.object({
  amountCredits: z.number().int().min(1000).max(10_000_000), // min $10
  method: z.enum(["BANK", "CRYPTO", "STRIPE"]),
  destination: z.string().trim().min(4).max(200),
});

export const walletAuthSchema = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  nonce: z.string().min(8).max(128),
  signature: z.string().min(32).max(1024),
  message: z.string().min(20).max(1024),
});

export const adminUserUpdateSchema = z.object({
  role: z.enum(["USER", "VENUE_OWNER", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]).optional(),
});

export const adminOrgUpdateSchema = z.object({
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]).optional(),
  plan: z.enum(["FREE", "PRO", "ENTERPRISE"]).optional(),
  rakeBps: z.number().int().min(0).max(2000).optional(),
  venueFeeBps: z.number().int().min(0).max(2000).optional(),
});

export const adminPayoutSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "MARK_PAID"]),
  note: z.string().trim().max(300).optional(),
});
