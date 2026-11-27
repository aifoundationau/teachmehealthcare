import { eq } from "drizzle-orm";

import { requireSuperAdmin, requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { pricedItems } from "@/server/db/schema";
import { ApiError, json, parseId, parseJson, route } from "@/server/http";
import { getPricingSettings, itemUpdateSchema, pricedItemResponse } from "@/server/pricing";

export const dynamic = "force-dynamic";

type Params = { itemId: string };

/** Changes a service or product (name, description, kind, token price, shown or hidden). SuperAdmin only. */
export const PUT = route<Params>(async (req, { params }) => {
  const user = await requireUser(req);
  requireSuperAdmin(user);
  const id = parseId(params.itemId, "Item not found");
  const body = await parseJson(req, itemUpdateSchema);

  const updates: Partial<typeof pricedItems.$inferInsert> = { updatedBy: user.id };
  if (body.name !== undefined) updates.name = body.name;
  if (body.description !== undefined) updates.description = body.description || null;
  if (body.kind !== undefined) updates.kind = body.kind;
  if (body.token_price !== undefined) updates.tokenPrice = body.token_price;
  if (body.is_active !== undefined) updates.isActive = body.is_active;

  const db = await getDb();
  const [item] = await db.update(pricedItems).set(updates).where(eq(pricedItems.id, id)).returning();
  if (!item) throw new ApiError(404, "Item not found");
  const { audPerToken } = await getPricingSettings(db);
  return json(pricedItemResponse(item, audPerToken));
});

/** Removes a service or product from the price list. SuperAdmin only. */
export const DELETE = route<Params>(async (req, { params }) => {
  requireSuperAdmin(await requireUser(req));
  const id = parseId(params.itemId, "Item not found");
  const db = await getDb();
  const deleted = await db.delete(pricedItems).where(eq(pricedItems.id, id)).returning({ id: pricedItems.id });
  if (!deleted.length) throw new ApiError(404, "Item not found");
  return new Response(null, { status: 204 });
});
