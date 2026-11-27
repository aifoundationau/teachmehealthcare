/** Token price and the SuperAdmin's price list. See lib/money.ts for the money rules. */

import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import {
  DEFAULT_AUD_PER_TOKEN,
  INVOICE_CURRENCY,
  MAX_AUD_PER_TOKEN,
  MAX_ITEM_TOKENS,
  roundUpWhole,
  tokensToAud,
} from "@/lib/money";

import type { Database } from "./db";
import { pricedItems, pricingSettings, type PricedItem } from "./db/schema";
import { optionalText, requiredText } from "./validation";

export const ITEM_KINDS = ["service", "product"] as const;

/** A positive amount, rounded up to a whole number, then range-checked. */
export const wholeNumber = (min: number, max: number) =>
  z
    .number()
    .positive()
    .transform(roundUpWhole)
    .pipe(z.number().int().min(min).max(max));

export const pricingUpdateSchema = z.object({
  aud_per_token: wholeNumber(1, MAX_AUD_PER_TOKEN),
});

export const itemCreateSchema = z.object({
  name: requiredText(1, 255),
  description: optionalText(1000),
  kind: z.enum(ITEM_KINDS),
  token_price: wholeNumber(1, MAX_ITEM_TOKENS),
  is_active: z.boolean().default(true),
});

export const itemUpdateSchema = z.object({
  name: requiredText(1, 255).optional(),
  description: optionalText(1000),
  kind: z.enum(ITEM_KINDS).optional(),
  token_price: wholeNumber(1, MAX_ITEM_TOKENS).optional(),
  is_active: z.boolean().optional(),
});

export interface PricingSettings {
  audPerToken: number;
  updatedAt: Date | null;
}

export async function getPricingSettings(db: Database): Promise<PricingSettings> {
  const [row] = await db.select().from(pricingSettings).where(eq(pricingSettings.id, 1));
  return row
    ? { audPerToken: row.audPerToken, updatedAt: row.updatedAt }
    : { audPerToken: DEFAULT_AUD_PER_TOKEN, updatedAt: null };
}

export async function setAudPerToken(db: Database, audPerToken: number, userId: number) {
  const now = new Date();
  await db
    .insert(pricingSettings)
    .values({ id: 1, audPerToken, updatedBy: userId, updatedAt: now })
    .onConflictDoUpdate({ target: pricingSettings.id, set: { audPerToken, updatedBy: userId, updatedAt: now } });
}

export async function listPricedItems(db: Database, { includeInactive = false } = {}) {
  const query = db.select().from(pricedItems);
  return includeInactive
    ? query.orderBy(asc(pricedItems.name), asc(pricedItems.id))
    : query.where(eq(pricedItems.isActive, true)).orderBy(asc(pricedItems.name), asc(pricedItems.id));
}

export function pricedItemResponse(item: PricedItem, audPerToken: number) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    kind: item.kind,
    token_price: item.tokenPrice,
    aud_price: tokensToAud(item.tokenPrice, audPerToken),
    is_active: item.isActive,
    updated_at: (item.updatedAt ?? item.createdAt).toISOString(),
  };
}

export function pricingResponse(settings: PricingSettings, items: PricedItem[]) {
  return {
    invoice_currency: INVOICE_CURRENCY,
    aud_per_token: settings.audPerToken,
    default_aud_per_token: DEFAULT_AUD_PER_TOKEN,
    updated_at: settings.updatedAt?.toISOString() ?? null,
    items: items.map((item) => pricedItemResponse(item, settings.audPerToken)),
  };
}
