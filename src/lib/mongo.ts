import mongoose, { Schema, model, models, type Model } from "mongoose";

/**
 * MongoDB stores the high-volume, non-financial streams:
 * activity logs, live game event feeds and notifications.
 * All money moves live in PostgreSQL - never here.
 *
 * The app runs fine without Mongo (logs are skipped) so that local
 * development and previews stay lightweight.
 */

const globalForMongo = globalThis as unknown as {
  mongoose?: Promise<typeof mongoose>;
};

export async function connectMongo(): Promise<typeof mongoose | null> {
  const uri = process.env.MONGODB_URI;
  if (!uri) return null;
  if (!globalForMongo.mongoose) {
    globalForMongo.mongoose = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
  }
  try {
    return await globalForMongo.mongoose;
  } catch {
    // Mongo unavailable: degrade gracefully instead of crashing requests
    globalForMongo.mongoose = undefined;
    return null;
  }
}

const ActivityLogSchema = new Schema(
  {
    userId: String,
    orgId: String,
    gameId: String,
    type: String, // SIGN_IN, GAME_CREATED, ENTRY_MADE, DRAW_EXECUTED, ...
    message: String,
    ip: String,
    userAgent: String,
    meta: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ActivityLogSchema.index({ createdAt: -1 });
ActivityLogSchema.index({ type: 1, createdAt: -1 });

const GameEventSchema = new Schema(
  {
    gameId: { type: String, index: true },
    type: String, // ENTRY, DRAW, BET, SETTLE, TX_CONFIRMED
    payload: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const NotificationSchema = new Schema(
  {
    userId: { type: String, index: true },
    title: String,
    body: String,
    read: { type: Boolean, default: false },
    meta: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export type ActivityLogDoc = mongoose.InferSchemaType<typeof ActivityLogSchema>;
export type GameEventDoc = mongoose.InferSchemaType<typeof GameEventSchema>;
export type NotificationDoc = mongoose.InferSchemaType<typeof NotificationSchema>;

export const ActivityLog: Model<ActivityLogDoc> =
  models.ActivityLog || model<ActivityLogDoc>("ActivityLog", ActivityLogSchema);

export const GameEvent: Model<GameEventDoc> =
  models.GameEvent || model<GameEventDoc>("GameEvent", GameEventSchema);

export const Notification: Model<NotificationDoc> =
  models.Notification || model<NotificationDoc>("Notification", NotificationSchema);

/** Fire-and-forget activity logging. Never throws into the request path. */
export async function logActivity(entry: {
  userId?: string;
  orgId?: string;
  gameId?: string;
  type: string;
  message?: string;
  ip?: string;
  userAgent?: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await connectMongo();
    if (!globalForMongo.mongoose) return;
    await ActivityLog.create(entry);
  } catch {
    // logging must never break the request
  }
}

/** Fire-and-forget game event push for live feeds. */
export async function pushGameEvent(entry: {
  gameId: string;
  type: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  try {
    await connectMongo();
    if (!globalForMongo.mongoose) return;
    await GameEvent.create(entry);
  } catch {
    // ignore
  }
}
