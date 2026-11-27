import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireSuperAdmin, requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { superadminMessages } from "@/server/db/schema";
import { json, parseQuery, route } from "@/server/http";
import { MESSAGE_STATUSES, messageResponse } from "@/server/messages";

export const dynamic = "force-dynamic";

const querySchema = z.object({ status: z.enum(MESSAGE_STATUSES).optional() });

/** Written messages sent to the SuperAdmin, newest first. SuperAdmin only. */
export const GET = route(async (req) => {
  requireSuperAdmin(await requireUser(req));
  const { status } = parseQuery(req, querySchema);

  const db = await getDb();
  const query = db.select().from(superadminMessages);
  const rows = await (status ? query.where(eq(superadminMessages.status, status)) : query)
    .orderBy(desc(superadminMessages.createdAt), desc(superadminMessages.id))
    .limit(200);
  return json(rows.map(messageResponse));
});
