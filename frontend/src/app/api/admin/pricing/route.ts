import { requireSuperAdmin, requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { json, parseJson, route } from "@/server/http";
import {
  getPricingSettings,
  listPricedItems,
  pricingResponse,
  pricingUpdateSchema,
  setAudPerToken,
} from "@/server/pricing";

export const dynamic = "force-dynamic";

/** The full price list, including hidden items. SuperAdmin only. */
export const GET = route(async (req) => {
  requireSuperAdmin(await requireUser(req));
  const db = await getDb();
  const [settings, items] = await Promise.all([
    getPricingSettings(db),
    listPricedItems(db, { includeInactive: true }),
  ]);
  return json(pricingResponse(settings, items));
});

/** Sets the AUD price of one token (a whole number of dollars, rounded up). SuperAdmin only. */
export const PUT = route(async (req) => {
  const user = await requireUser(req);
  requireSuperAdmin(user);
  const body = await parseJson(req, pricingUpdateSchema);

  const db = await getDb();
  await setAudPerToken(db, body.aud_per_token, user.id);
  const [settings, items] = await Promise.all([
    getPricingSettings(db),
    listPricedItems(db, { includeInactive: true }),
  ]);
  return json(pricingResponse(settings, items));
});
