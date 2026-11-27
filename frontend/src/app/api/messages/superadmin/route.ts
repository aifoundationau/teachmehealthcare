import { desc, eq } from "drizzle-orm";

import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { superadminMessages } from "@/server/db/schema";
import { APP_TAG } from "@/server/env";
import { ApiError, json, parseJson, route } from "@/server/http";
import { MESSAGE_COOLDOWN_SECONDS, messageResponse, sendMessageSchema } from "@/server/messages";
import { claimRateLimit } from "@/server/rateLimit";

export const dynamic = "force-dynamic";

/** The signed-in user's own messages to the SuperAdmin, newest first: their written record. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const db = await getDb();
  const rows = await db
    .select()
    .from(superadminMessages)
    .where(eq(superadminMessages.senderId, user.id))
    .orderBy(desc(superadminMessages.createdAt), desc(superadminMessages.id))
    .limit(50);
  return json(rows.map(messageResponse));
});

/** Sends a written message (e.g. a refund request) to the SuperAdmin. */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  const body = await parseJson(req, sendMessageSchema);

  const db = await getDb();
  const limit = await claimRateLimit(db, `superadmin-message:${user.id}`, MESSAGE_COOLDOWN_SECONDS);
  if (!limit.allowed) {
    throw new ApiError(429, `Please wait ${limit.retryAfterSeconds} seconds before sending another message.`);
  }

  const [message] = await db
    .insert(superadminMessages)
    .values({
      senderId: user.id,
      senderEmail: user.email,
      senderName: user.fullName,
      category: body.category,
      subject: body.subject,
      body: body.body,
      appTag: APP_TAG,
    })
    .returning();
  return json(messageResponse(message), 201);
});
