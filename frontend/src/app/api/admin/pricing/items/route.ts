import { requireSuperAdmin, requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { pricedItems } from "@/server/db/schema";
import { APP_TAG } from "@/server/env";
import { json, parseJson, route } from "@/server/http";
import { getPricingSettings, itemCreateSchema, pricedItemResponse } from "@/server/pricing";

export const dynamic = "force-dynamic";

/** Adds a service or product, priced in whole tokens. SuperAdmin only. */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  requireSuperAdmin(user);
  const body = await parseJson(req, itemCreateSchema);

  const db = await getDb();
  const [item] = await db
    .insert(pricedItems)
    .values({
      name: body.name,
      description: body.description || null,
      kind: body.kind,
      tokenPrice: body.token_price,
      isActive: body.is_active,
      appTag: APP_TAG,
      updatedBy: user.id,
    })
    .returning();
  const { audPerToken } = await getPricingSettings(db);
  return json(pricedItemResponse(item, audPerToken), 201);
});
