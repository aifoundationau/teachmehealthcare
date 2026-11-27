import { INVOICE_CURRENCY, MAX_CONTRIBUTION_AUD, MIN_CONTRIBUTION_AUD } from "@/lib/money";
import { APP_TAG, env } from "@/server/env";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

/** Stripe publishable key and contribution options for the supporter form. Whole AUD only. */
export function GET() {
  return json({
    stripe_publishable_key: env.stripePublishableKey,
    app_tag: APP_TAG,
    project_name: "TeachMeHealth LMS",
    default_currency: "aud",
    invoice_currency: INVOICE_CURRENCY,
    supported_amounts_aud: [10, 25, 50, 100],
    min_amount_aud: MIN_CONTRIBUTION_AUD,
    max_amount_aud: MAX_CONTRIBUTION_AUD,
  });
}
