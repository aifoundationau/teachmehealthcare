import type { NextRequest } from "next/server";

import { INVOICE_CURRENCY } from "@/lib/money";
import { getAudUsdRate } from "@/server/fx";
import { json, route } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * Currency context for the browser: the invoice currency (always AUD), the AUD to USD
 * reference rate for showing international visitors an estimate (null when unavailable),
 * and the visitor's country from their IP address, which sets their default pricing region
 * until they save a geotag of their own. Needs no database, so it works even when the
 * database is down.
 */
export const GET = route(async (req: NextRequest) => {
  const rate = await getAudUsdRate();
  return json({
    invoice_currency: INVOICE_CURRENCY,
    usd: rate ? { usd_per_aud: rate.usdPerAud, as_of: rate.asOf, source: rate.source } : null,
    // Set by Vercel on every request; absent in local development.
    detected_country: req.headers.get("x-vercel-ip-country") || null,
  });
});
