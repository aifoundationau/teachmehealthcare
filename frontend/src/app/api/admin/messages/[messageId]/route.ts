import { eq } from "drizzle-orm";

import { requireSuperAdmin, requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { superadminMessages } from "@/server/db/schema";
import { ApiError, json, parseId, parseJson, route } from "@/server/http";
import { messageResponse, updateMessageSchema } from "@/server/messages";

export const dynamic = "force-dynamic";

type Params = { messageId: string };

/** Marks a message resolved or reopens it. SuperAdmin only. */
export const PATCH = route<Params>(async (req, { params }) => {
  const user = await requireUser(req);
  requireSuperAdmin(user);
  const id = parseId(params.messageId, "Message not found");
  const { status } = await parseJson(req, updateMessageSchema);

  const db = await getDb();
  const resolved = status === "resolved";
  const [message] = await db
    .update(superadminMessages)
    .set({ status, resolvedAt: resolved ? new Date() : null, resolvedBy: resolved ? user.id : null })
    .where(eq(superadminMessages.id, id))
    .returning();
  if (!message) throw new ApiError(404, "Message not found");
  return json(messageResponse(message));
});
