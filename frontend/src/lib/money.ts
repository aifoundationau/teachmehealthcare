/**
 * Money rules, shared by the browser and the API:
 *
 * - Every price, charge and invoice is in Australian Dollars (AUD).
 * - The business only uses whole numbers. Any amount that comes out fractional is rounded UP
 *   to the next whole number (AUD$12.10 becomes AUD$13; 2.5 tokens becomes 3).
 * - Prices of services and products are set in whole tokens. One token costs AUD$1 unless a
 *   SuperAdmin sets a different (whole-dollar) token price.
 * - Visitors outside Australia and New Zealand also see an estimated USD conversion, shown with
 *   at most 3 decimal places. The conversion is information only: the charge stays in AUD.
 */

export const INVOICE_CURRENCY = "AUD";
export const DEFAULT_AUD_PER_TOKEN = 1;

/** Contribution limits in whole AUD (data-contracts.md, Domain 6). */
export const MIN_CONTRIBUTION_AUD = 5;
export const MAX_CONTRIBUTION_AUD = 10_000;

/** Largest token price and item price a SuperAdmin can set. */
export const MAX_AUD_PER_TOKEN = 10_000;
export const MAX_ITEM_TOKENS = 1_000_000;

/** Decimal places allowed in a currency conversion. */
export const CONVERSION_DECIMALS = 3;

/** Drops floating-point noise, e.g. 0.1 * 3 * 100 = 30.000000000000004 becomes 30. */
function withoutFloatNoise(value: number): number {
  return Number(value.toPrecision(12));
}

/** Rounds up to a whole number: 12.1 becomes 13, 30.000000000000004 (float noise) stays 30. */
export function roundUpWhole(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError("Amount must be a finite number.");
  return Math.ceil(withoutFloatNoise(value)) + 0; // + 0 turns -0 into 0
}

/** Rounds up to at most `CONVERSION_DECIMALS` places, for currency conversions only. */
export function roundUpConversion(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError("Amount must be a finite number.");
  const factor = 10 ** CONVERSION_DECIMALS;
  return withoutFloatNoise(Math.ceil(withoutFloatNoise(value * factor)) / factor) + 0;
}

/** AUD price of a number of tokens, as a whole number of dollars. */
export function tokensToAud(tokens: number, audPerToken: number): number {
  return roundUpWhole(roundUpWhole(tokens) * roundUpWhole(audPerToken));
}

/** "AUD$1,250". Always whole dollars. */
export function formatAud(amount: number): string {
  return `AUD$${roundUpWhole(amount).toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
}

/** "1 token", "25 tokens". */
export function formatTokens(tokens: number): string {
  const whole = roundUpWhole(tokens);
  return `${whole.toLocaleString("en-AU", { maximumFractionDigits: 0 })} ${whole === 1 ? "token" : "tokens"}`;
}

/** USD equivalent of a whole-dollar AUD amount, rounded up to at most 3 decimal places. */
export function audToUsd(aud: number, usdPerAud: number): number {
  return roundUpConversion(roundUpWhole(aud) * usdPerAud);
}

/** "USD$17.563" (2 to 3 decimal places). */
export function formatUsd(amount: number): string {
  return `USD$${roundUpConversion(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: CONVERSION_DECIMALS,
  })}`;
}

/**
 * Parses what someone typed into an amount box: anything numeric is rounded up to a whole
 * number; blanks and non-numbers give null.
 */
export function parseWholeAmount(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0) return null;
  return roundUpWhole(value);
}

// ---------------------------------------------------------------------------
// Pricing region
// ---------------------------------------------------------------------------

/** AU_NZ: prices in AUD only. INTERNATIONAL: AUD plus an estimated USD conversion. */
export type PricingRegion = "AU_NZ" | "INTERNATIONAL";

/**
 * Region for a country name or ISO code. Blank or missing country gives null (unknown),
 * so the caller can fall back to another signal.
 */
export function regionForCountry(country: string | null | undefined): PricingRegion | null {
  const value = (country ?? "").trim().toLowerCase();
  if (!value) return null;
  if (
    value === "au" ||
    value === "aus" ||
    value === "nz" ||
    value === "nzl" ||
    value.includes("australia") ||
    value.includes("new zealand") ||
    value.includes("aotearoa")
  ) {
    return "AU_NZ";
  }
  return "INTERNATIONAL";
}

/** Region guessed from an IANA timezone; null when the timezone is missing. */
export function regionForTimezone(timezone: string | null | undefined): PricingRegion | null {
  if (!timezone) return null;
  if (
    timezone.startsWith("Australia/") ||
    timezone === "Pacific/Auckland" ||
    timezone === "Pacific/Chatham" ||
    timezone === "Antarctica/Macquarie"
  ) {
    return "AU_NZ";
  }
  return "INTERNATIONAL";
}

/**
 * The user's pricing region, from the strongest signal available:
 * 1. the country in the geotag they saved (GPS detection or their own entry),
 * 2. the country of their IP address, as reported by the hosting platform,
 * 3. their browser's timezone,
 * 4. otherwise Australia, the business's home region.
 */
export function resolvePricingRegion(signals: {
  savedGeotagCountry?: string | null;
  ipCountry?: string | null;
  browserTimezone?: string | null;
}): PricingRegion {
  return (
    regionForCountry(signals.savedGeotagCountry) ??
    regionForCountry(signals.ipCountry) ??
    regionForTimezone(signals.browserTimezone) ??
    "AU_NZ"
  );
}

export const REGION_LABELS: Record<PricingRegion, string> = {
  AU_NZ: "Australia & New Zealand: prices in AUD",
  INTERNATIONAL: "International: prices in AUD, with an estimated USD conversion",
};

export const AUD_INVOICE_DISCLAIMER =
  "All prices, invoices and receipts are in Australian Dollars (AUD), and your card is charged in AUD.";

export const USD_ESTIMATE_DISCLAIMER =
  "USD amounts are estimates for information only, based on a published reference rate. Your bank or card issuer converts the AUD charge at its own rate and may add fees.";
