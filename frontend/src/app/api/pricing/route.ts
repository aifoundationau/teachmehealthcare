import { getDb } from "@/server/db";
import { json, route } from "@/server/http";
import { getPricingSettings, listPricedItems, pricingResponse } from "@/server/pricing";

export const dynamic = "force-dynamic";

/** Public price list: the AUD price of one token and every active service and product. */
export const GET = route(async () => {
  const db = await getDb();
  const [settings, items] = await Promise.all([getPricingSettings(db), listPricedItems(db)]);
  return json(pricingResponse(settings, items));
});
