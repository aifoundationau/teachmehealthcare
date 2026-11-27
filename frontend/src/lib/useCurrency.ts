"use client";

import { useEffect, useState } from "react";

import { getStoredGeoSettings, hasStoredGeoSettings } from "./geoSettings";
import { resolvePricingRegion, type PricingRegion } from "./money";

interface CurrencyApiResponse {
  invoice_currency: string;
  usd: { usd_per_aud: number; as_of: string; source: string } | null;
  detected_country: string | null;
}

export interface UsdRate {
  usdPerAud: number;
  asOf: string;
  source: string;
}

export interface CurrencyContext {
  region: PricingRegion;
  /** True outside Australia and New Zealand: show a USD estimate next to AUD prices. */
  showUsd: boolean;
  /** The AUD to USD reference rate, or null while loading or when unavailable. */
  usd: UsdRate | null;
  loading: boolean;
}

// One request per page load, shared by every component that shows prices.
let currencyRequest: Promise<CurrencyApiResponse | null> | null = null;

function loadCurrency(): Promise<CurrencyApiResponse | null> {
  currencyRequest ??= fetch("/api/currency")
    .then((res) => (res.ok ? (res.json() as Promise<CurrencyApiResponse>) : null))
    .catch(() => null)
    .then((data) => {
      if (!data) currencyRequest = null; // let the next component try again
      return data;
    });
  return currencyRequest;
}

/**
 * The visitor's pricing region and the AUD to USD rate. The region follows the country in
 * the geotag they saved; until they save one, it follows their IP address's country, then
 * their browser's timezone, and otherwise defaults to Australia. It updates as soon as the
 * geotag is changed.
 */
export function useCurrency(): CurrencyContext {
  const [savedCountry, setSavedCountry] = useState<string | null>(null);
  const [timezone, setTimezone] = useState<string | null>(null);
  const [api, setApi] = useState<CurrencyApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const readGeotag = () => setSavedCountry(hasStoredGeoSettings() ? getStoredGeoSettings().country : null);
    readGeotag();
    window.addEventListener("geoSettingsChanged", readGeotag);
    try {
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || null);
    } catch {
      setTimezone(null);
    }

    let cancelled = false;
    loadCurrency().then((data) => {
      if (cancelled) return;
      setApi(data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      window.removeEventListener("geoSettingsChanged", readGeotag);
    };
  }, []);

  const region = resolvePricingRegion({
    savedGeotagCountry: savedCountry,
    ipCountry: api?.detected_country,
    browserTimezone: timezone,
  });
  const usd = api?.usd
    ? { usdPerAud: api.usd.usd_per_aud, asOf: api.usd.as_of, source: api.usd.source }
    : null;

  return { region, showUsd: region === "INTERNATIONAL", usd, loading };
}
