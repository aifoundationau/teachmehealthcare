"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Eye, EyeOff, Inbox, Loader2, Pencil, Plus, Save, ShieldCheck, Trash2, X } from "lucide-react";

import { AudPrice, CurrencyDisclaimer } from "@/components/AudPrice";
import { apiFetch } from "@/lib/api";
import {
  MAX_AUD_PER_TOKEN,
  MAX_ITEM_TOKENS,
  REGION_LABELS,
  formatAud,
  formatTokens,
  parseWholeAmount,
  tokensToAud,
} from "@/lib/money";
import { useAccount } from "@/lib/useAccount";
import { useCurrency } from "@/lib/useCurrency";

interface PricedItem {
  id: number;
  name: string;
  description: string | null;
  kind: "service" | "product";
  token_price: number;
  aud_price: number;
  is_active: boolean;
}

interface Pricing {
  invoice_currency: string;
  aud_per_token: number;
  default_aud_per_token: number;
  updated_at: string | null;
  items: PricedItem[];
}

type ItemForm = {
  id: number | null;
  name: string;
  kind: "service" | "product";
  tokens: string;
  description: string;
  isActive: boolean;
};

const EMPTY_FORM: ItemForm = { id: null, name: "", kind: "service", tokens: "", description: "", isActive: true };

async function errorText(res: Response, fallback: string) {
  const data = await res.json().catch(() => null);
  return typeof data?.detail === "string" && res.status < 500 ? data.detail : fallback;
}

export default function PricingView() {
  const currency = useCurrency();
  const { state: accountState, isSuperAdmin } = useAccount();
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const accountReady = accountState.status !== "loading";

  const loadPricing = useCallback(async () => {
    try {
      const res = await apiFetch(isSuperAdmin ? "/admin/pricing" : "/pricing");
      if (!res.ok) throw new Error();
      setPricing(await res.json());
      setLoadError(null);
    } catch {
      setLoadError("Prices can't be loaded right now. Please try again later.");
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (accountReady) loadPricing();
  }, [accountReady, loadPricing]);

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-xl bg-[#0c121b] border border-[#1b2636] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Coins className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">Price of one token</p>
              {pricing ? (
                <AudPrice aud={pricing.aud_per_token} currency={currency} audClassName="text-lg font-extrabold text-white" />
              ) : (
                <span className="text-gray-500 text-xs">{loadError ? "Unavailable" : "Loading..."}</span>
              )}
            </div>
          </div>
          <p className="text-[11px] text-gray-400 max-w-xs">
            You exchange money for tokens. Tokens give you more flexible payment options, because one payment may be
            distributed to multiple service providers.{" "}
            <Link href="/terms#tokens" className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2">
              How tokens work
            </Link>
          </p>
        </div>
        <p className="text-[11px] text-gray-400">
          <span className="text-gray-300 font-semibold">Your region:</span> {REGION_LABELS[currency.region]}. Your
          region follows the country in your geotag (the Geotag button at the bottom of the{" "}
          <Link href="/" className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2">
            home page
          </Link>
          ), or your internet location until you save one.
        </p>
      </div>

      <div className="rounded-xl bg-[#0c121b] border border-[#1b2636] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1b2636] flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Services and products</h2>
          <span className="text-[10px] text-gray-500">Prices in whole tokens, charged in AUD</span>
        </div>
        {loadError ? (
          <p className="p-4 text-xs text-amber-300">{loadError}</p>
        ) : !pricing ? (
          <p className="p-4 text-xs text-gray-400 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading prices...
          </p>
        ) : pricing.items.length === 0 ? (
          <p className="p-4 text-xs text-gray-400">No services or products are listed yet.</p>
        ) : (
          <ul className="divide-y divide-[#1b2636]">
            {pricing.items.map((item) => (
              <li key={item.id} className={`px-4 py-3 flex items-start justify-between gap-4 ${item.is_active ? "" : "opacity-60"}`}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-white text-sm">{item.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#131c2a] border border-[#223145] text-gray-400 capitalize">
                      {item.kind}
                    </span>
                    {!item.is_active && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">Hidden from customers</span>
                    )}
                  </div>
                  {item.description && <p className="text-xs text-gray-400 mt-0.5">{item.description}</p>}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-semibold text-amber-300">{formatTokens(item.token_price)}</div>
                  <AudPrice aud={item.aud_price} currency={currency} className="items-end" audClassName="text-xs text-white" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CurrencyDisclaimer currency={currency} />

      {isSuperAdmin && pricing && <SuperAdminPricingPanel pricing={pricing} onChanged={loadPricing} />}
    </div>
  );
}

/** Token price and price-list editing. The server only accepts these changes from a SuperAdmin. */
function SuperAdminPricingPanel({ pricing, onChanged }: { pricing: Pricing; onChanged: () => Promise<void> }) {
  const [tokenPriceInput, setTokenPriceInput] = useState(String(pricing.aud_per_token));
  const [form, setForm] = useState<ItemForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => setTokenPriceInput(String(pricing.aud_per_token)), [pricing.aud_per_token]);

  const newTokenPrice = parseWholeAmount(tokenPriceInput);
  const formTokens = parseWholeAmount(form.tokens);

  const run = async (action: () => Promise<Response>, success: string, failure: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await action();
      if (!res.ok) {
        setNotice({ kind: "error", text: await errorText(res, failure) });
        return false;
      }
      await onChanged();
      setNotice({ kind: "ok", text: success });
      return true;
    } catch {
      setNotice({ kind: "error", text: "Couldn't reach the server. Please try again." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveTokenPrice = () => {
    if (newTokenPrice === null || newTokenPrice > MAX_AUD_PER_TOKEN) {
      setNotice({ kind: "error", text: `Enter a whole-dollar token price from AUD$1 to ${formatAud(MAX_AUD_PER_TOKEN)}.` });
      return;
    }
    run(
      () => apiFetch("/admin/pricing", { method: "PUT", body: JSON.stringify({ aud_per_token: newTokenPrice }) }),
      `One token now costs ${formatAud(newTokenPrice)}.`,
      "The token price couldn't be saved."
    );
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formTokens === null || formTokens > MAX_ITEM_TOKENS) {
      setNotice({ kind: "error", text: `Enter a whole number of tokens from 1 to ${MAX_ITEM_TOKENS.toLocaleString("en-AU")}.` });
      return;
    }
    const payload = JSON.stringify({
      name: form.name,
      kind: form.kind,
      token_price: formTokens,
      description: form.description,
      is_active: form.isActive,
    });
    const ok = await run(
      () =>
        form.id === null
          ? apiFetch("/admin/pricing/items", { method: "POST", body: payload })
          : apiFetch(`/admin/pricing/items/${form.id}`, { method: "PUT", body: payload }),
      form.id === null ? `Added "${form.name}".` : `Updated "${form.name}".`,
      "The item couldn't be saved. Check that it has a name."
    );
    if (ok) setForm(EMPTY_FORM);
  };

  const toggleVisible = (item: PricedItem) =>
    run(
      () => apiFetch(`/admin/pricing/items/${item.id}`, { method: "PUT", body: JSON.stringify({ is_active: !item.is_active }) }),
      item.is_active ? `"${item.name}" is now hidden from customers.` : `"${item.name}" is now shown to customers.`,
      "The item couldn't be updated."
    );

  const deleteItem = (item: PricedItem) => {
    if (!window.confirm(`Delete "${item.name}" from the price list? To keep it but stop selling it, hide it instead.`)) return;
    run(
      () => apiFetch(`/admin/pricing/items/${item.id}`, { method: "DELETE" }),
      `Deleted "${item.name}".`,
      "The item couldn't be deleted."
    );
  };

  const inputClass =
    "w-full bg-[#121a24] border border-[#253346] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500";

  return (
    <section className="p-4 sm:p-5 rounded-xl bg-[#100d1c] border border-purple-800/50 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-purple-300" /> SuperAdmin pricing
        </h2>
        <Link
          href="/admin/messages"
          className="flex items-center gap-1.5 text-[11px] text-purple-300 hover:text-white px-2.5 py-1 rounded-full border border-purple-700/60"
        >
          <Inbox className="w-3.5 h-3.5" /> Written requests (refunds)
        </Link>
      </div>

      {notice && (
        <p role="status" className={`text-[11px] ${notice.kind === "ok" ? "text-emerald-300" : "text-amber-300"}`}>
          {notice.text}
        </p>
      )}

      {/* Token price */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-gray-200">Price of one token (whole AUD)</h3>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400">1 token =</span>
          <span className="text-xs text-gray-400">AUD$</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_AUD_PER_TOKEN}
            step={1}
            value={tokenPriceInput}
            onChange={(e) => setTokenPriceInput(e.target.value)}
            aria-label="Price of one token in whole Australian dollars"
            className={`${inputClass} !w-28`}
          />
          <button
            type="button"
            onClick={saveTokenPrice}
            disabled={busy || newTokenPrice === pricing.aud_per_token}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-xs font-semibold disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" /> Save token price
          </button>
        </div>
        <p className="text-[10px] text-gray-500">
          Default {formatAud(pricing.default_aud_per_token)}.
          {newTokenPrice !== null && String(newTokenPrice) !== tokenPriceInput.trim() && (
            <span className="text-cyan-300"> Whole dollars only: this will be saved as {formatAud(newTokenPrice)}.</span>
          )}{" "}
          Changing it changes the AUD price of every item below.
        </p>
      </div>

      {/* Add or edit an item */}
      {/* noValidate: the browser would reject 7.2 for a step-1 field; our rule is to round it up instead. */}
      <form onSubmit={saveItem} noValidate className="space-y-2 pt-4 border-t border-purple-900/50">
        <h3 className="text-xs font-semibold text-gray-200">
          {form.id === null ? "Add a service or product" : `Edit "${form.name || "item"}"`}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input
            type="text"
            placeholder="Name"
            maxLength={255}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            aria-label="Item name"
            className={`${inputClass} sm:col-span-3`}
          />
          <select
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value as ItemForm["kind"] })}
            aria-label="Service or product"
            className={`${inputClass} sm:col-span-1`}
          >
            <option value="service">Service</option>
            <option value="product">Product</option>
          </select>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_ITEM_TOKENS}
            step={1}
            placeholder="Tokens"
            value={form.tokens}
            onChange={(e) => setForm({ ...form, tokens: e.target.value })}
            aria-label="Price in whole tokens"
            className={`${inputClass} sm:col-span-2`}
          />
        </div>
        <textarea
          rows={2}
          placeholder="Description (optional)"
          maxLength={1000}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          aria-label="Item description"
          className={`${inputClass} resize-y`}
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-[11px] text-gray-300">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Shown to customers
          </label>
          {formTokens !== null && (
            <span className="text-[11px] text-gray-400">
              {formatTokens(formTokens)} = {formatAud(tokensToAud(formTokens, pricing.aud_per_token))}
              {String(formTokens) !== form.tokens.trim() && <span className="text-cyan-300"> (rounded up to whole tokens)</span>}
            </span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            {form.id !== null && (
              <button
                type="button"
                onClick={() => setForm(EMPTY_FORM)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#2b3550] text-gray-300 text-xs"
              >
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-xs font-semibold disabled:opacity-40"
            >
              {form.id === null ? <Plus className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {form.id === null ? "Add item" : "Save changes"}
            </button>
          </div>
        </div>
      </form>

      {/* Manage existing items */}
      {pricing.items.length > 0 && (
        <div className="space-y-2 pt-4 border-t border-purple-900/50">
          <h3 className="text-xs font-semibold text-gray-200">Manage the price list</h3>
          <ul className="space-y-1.5">
            {pricing.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                <span className={`truncate ${item.is_active ? "text-gray-200" : "text-gray-500"}`}>
                  {item.name} · {formatTokens(item.token_price)}
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        id: item.id,
                        name: item.name,
                        kind: item.kind,
                        tokens: String(item.token_price),
                        description: item.description ?? "",
                        isActive: item.is_active,
                      })
                    }
                    title="Edit"
                    className="p-1.5 rounded hover:bg-purple-900/40 text-gray-300"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleVisible(item)}
                    disabled={busy}
                    title={item.is_active ? "Hide from customers" : "Show to customers"}
                    className="p-1.5 rounded hover:bg-purple-900/40 text-gray-300"
                  >
                    {item.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteItem(item)}
                    disabled={busy}
                    title="Delete"
                    className="p-1.5 rounded hover:bg-rose-900/40 text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
