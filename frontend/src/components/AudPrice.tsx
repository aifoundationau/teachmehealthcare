"use client";

import Link from "next/link";
import { Info } from "lucide-react";

import {
  AUD_INVOICE_DISCLAIMER,
  USD_ESTIMATE_DISCLAIMER,
  audToUsd,
  formatAud,
  formatUsd,
} from "@/lib/money";
import type { CurrencyContext } from "@/lib/useCurrency";

/** A whole-dollar AUD price, with the USD estimate beneath it for visitors outside AU/NZ. */
export function AudPrice({
  aud,
  currency,
  className = "",
  audClassName = "font-bold text-white",
}: {
  aud: number;
  currency: CurrencyContext;
  className?: string;
  audClassName?: string;
}) {
  return (
    <span className={`inline-flex flex-col leading-tight ${className}`}>
      <span className={audClassName}>{formatAud(aud)}</span>
      {currency.showUsd && currency.usd && (
        <span className="text-[10px] font-normal text-gray-400" title="Estimate only: you are charged in AUD">
          ≈ {formatUsd(audToUsd(aud, currency.usd.usdPerAud))}
        </span>
      )}
    </span>
  );
}

/** "All invoices are in AUD" notice, plus the USD estimate notice for visitors outside AU/NZ. */
export function CurrencyDisclaimer({
  currency,
  className = "",
}: {
  currency: CurrencyContext;
  className?: string;
}) {
  return (
    <div
      className={`flex gap-2 text-[10px] leading-relaxed text-gray-300 bg-[#0d131d] border border-cyan-900/50 rounded-lg p-2.5 ${className}`}
    >
      <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p>
          <strong className="text-white">{AUD_INVOICE_DISCLAIMER}</strong> We only charge whole dollars; any
          fractional amount is rounded up to the next dollar.
        </p>
        {currency.showUsd && (
          <p className="text-gray-400">
            {currency.usd ? (
              <>
                {USD_ESTIMATE_DISCLAIMER} Rate: AUD$1 ≈ {formatUsd(audToUsd(1, currency.usd.usdPerAud))} (
                {currency.usd.source}, {currency.usd.asOf}).
              </>
            ) : currency.loading ? (
              "Loading the USD conversion..."
            ) : (
              "The USD conversion is unavailable right now. Prices are in AUD."
            )}
          </p>
        )}
        <p className="text-gray-500">
          See our{" "}
          <Link href="/terms" className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2">
            Terms of Service
          </Link>{" "}
          for how tokens, invoices and refunds work.
        </p>
      </div>
    </div>
  );
}
