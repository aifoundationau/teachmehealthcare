"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, LogIn, Send } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

interface SentMessage {
  id: number;
  category: string;
  subject: string;
  body: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  refund_request: "Refund request",
  billing_question: "Billing question",
  general: "General message",
};

/**
 * Sends a written message to the SuperAdmin. Refund requests must be made this way
 * (Terms of Service, "Refunds"); the sender sees their past requests and their status.
 */
export default function RefundRequestForm() {
  const { state, signIn, signInError } = useAccount();
  const [category, setCategory] = useState("refund_request");
  const [subject, setSubject] = useState("Refund request");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [sent, setSent] = useState<SentMessage[]>([]);

  const loadSent = useCallback(async () => {
    const res = await apiFetch("/messages/superadmin").catch(() => null);
    if (res?.ok) setSent(await res.json());
  }, []);

  useEffect(() => {
    if (state.status === "signed_in") loadSent();
  }, [state.status, loadSent]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setNotice(null);
    try {
      const res = await apiFetch("/messages/superadmin", {
        method: "POST",
        body: JSON.stringify({ category, subject, body }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          kind: "error",
          text:
            res.status === 422
              ? "Please add a subject (at least 3 characters) and a message (at least 10 characters)."
              : typeof data?.detail === "string" && res.status < 500
                ? data.detail
                : "Your message couldn't be sent right now. Please try again later.",
        });
        return;
      }
      setNotice({ kind: "ok", text: "Sent. The SuperAdmin has your request in writing." });
      setBody("");
      await loadSent();
    } catch {
      setNotice({ kind: "error", text: "Couldn't reach the server. Please check your connection and try again." });
    } finally {
      setSending(false);
    }
  };

  if (state.status === "loading") {
    return (
      <div className="flex items-center gap-2 text-xs text-gray-400">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking your sign-in...
      </div>
    );
  }

  if (state.status === "error") {
    return <p className="text-xs text-amber-300">{state.message}</p>;
  }

  if (state.status === "signed_out") {
    return (
      <div className="space-y-2">
        <p className="text-xs text-gray-300">Sign in with Google to send a written request to the SuperAdmin.</p>
        <button
          type="button"
          onClick={signIn}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white hover:bg-gray-100 text-gray-900 text-xs font-bold shadow"
        >
          <LogIn className="w-3.5 h-3.5" /> Sign in with Google
        </button>
        {signInError && <p className="text-[11px] text-amber-300">{signInError}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSend} className="space-y-3">
        <p className="text-xs text-gray-400">
          Sending as <strong className="text-gray-200">{state.account.full_name}</strong> ({state.account.email})
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="text-[11px] text-gray-400 sm:col-span-1">
            Type
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                if (subject === CATEGORY_LABELS[category]) setSubject(CATEGORY_LABELS[e.target.value]);
              }}
              className="mt-1 w-full bg-[#121a24] border border-[#253346] rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-gray-400 sm:col-span-2">
            Subject
            <input
              type="text"
              value={subject}
              maxLength={200}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full bg-[#121a24] border border-[#253346] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </label>
        </div>
        <label className="block text-[11px] text-gray-400">
          Your request in writing
          <textarea
            rows={5}
            value={body}
            maxLength={5000}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What you paid for, the date, the amount in AUD, and why you are asking for a refund."
            className="mt-1 w-full bg-[#121a24] border border-[#253346] rounded-lg px-2.5 py-2 text-xs text-white placeholder-gray-500 resize-y focus:outline-none focus:border-cyan-500"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={sending}
            className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold shadow disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Send to the SuperAdmin
          </button>
          {notice && (
            <p role="status" className={`text-[11px] ${notice.kind === "ok" ? "text-emerald-300" : "text-amber-300"}`}>
              {notice.text}
            </p>
          )}
        </div>
      </form>

      {sent.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-white">Your written requests</h3>
          <ul className="space-y-2">
            {sent.map((m) => (
              <li key={m.id} className="p-2.5 rounded-lg bg-[#0d131d] border border-[#1e293b] text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-200">
                    {CATEGORY_LABELS[m.category] ?? m.category}: {m.subject}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      m.status === "resolved" ? "bg-emerald-950 text-emerald-300" : "bg-amber-950 text-amber-300"
                    }`}
                  >
                    {m.status === "resolved" ? "Resolved" : "Open"}
                  </span>
                </div>
                <p className="text-gray-500">Sent {new Date(m.created_at).toLocaleString("en-AU")}</p>
                <p className="text-gray-400 whitespace-pre-wrap mt-1">{m.body}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
