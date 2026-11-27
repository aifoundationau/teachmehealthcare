"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, LogIn, Mail, RotateCcw } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { useAccount } from "@/lib/useAccount";

interface Message {
  id: number;
  category: string;
  subject: string;
  body: string;
  status: "open" | "resolved";
  sender_name: string;
  sender_email: string;
  created_at: string;
  resolved_at: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  refund_request: "Refund request",
  billing_question: "Billing question",
  general: "General message",
};

/** Written messages to the SuperAdmin, including refund requests. The server allows SuperAdmins only. */
export default function SuperAdminInbox() {
  const { state, isSuperAdmin, signIn, signInError } = useAccount();
  const [filter, setFilter] = useState<"open" | "resolved" | "all">("open");
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch(`/admin/messages${filter === "all" ? "" : `?status=${filter}`}`);
      if (!res.ok) throw new Error();
      setMessages(await res.json());
    } catch {
      setError("Messages can't be loaded right now. Please try again later.");
    }
  }, [filter]);

  useEffect(() => {
    if (isSuperAdmin) load();
  }, [isSuperAdmin, load]);

  const setStatus = async (message: Message, status: Message["status"]) => {
    setBusyId(message.id);
    try {
      const res = await apiFetch(`/admin/messages/${message.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      setError("That message couldn't be updated. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (state.status === "loading") {
    return (
      <p className="flex items-center gap-2 text-xs text-gray-400">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking your sign-in...
      </p>
    );
  }
  if (state.status === "error") return <p className="text-xs text-amber-300">{state.message}</p>;
  if (state.status === "signed_out") {
    return (
      <div className="space-y-2">
        <p className="text-xs text-gray-300">Sign in with your SuperAdmin Google account.</p>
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
  if (!isSuperAdmin) {
    return <p className="text-xs text-amber-300">Only a SuperAdmin can read messages sent to the SuperAdmin.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-[11px]">
        {(["open", "resolved", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-full border capitalize ${
              filter === f ? "bg-purple-700 border-purple-500 text-white" : "border-[#2b3550] text-gray-400 hover:text-white"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-amber-300">{error}</p>}
      {!messages && !error && (
        <p className="flex items-center gap-2 text-xs text-gray-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading messages...
        </p>
      )}
      {messages && messages.length === 0 && <p className="text-xs text-gray-400">No {filter === "all" ? "" : filter} messages.</p>}

      <ul className="space-y-3">
        {messages?.map((m) => (
          <li key={m.id} className="p-4 rounded-xl bg-[#0c121b] border border-[#1b2636] space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">
                  {CATEGORY_LABELS[m.category] ?? m.category}: {m.subject}
                </p>
                <p className="text-[11px] text-gray-400">
                  From {m.sender_name} &lt;{m.sender_email}&gt; · {new Date(m.created_at).toLocaleString("en-AU")}
                  {m.resolved_at && ` · resolved ${new Date(m.resolved_at).toLocaleString("en-AU")}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`mailto:${m.sender_email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#2b3550] text-[11px] text-gray-300 hover:text-white"
                >
                  <Mail className="w-3.5 h-3.5" /> Reply in writing
                </a>
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => setStatus(m, m.status === "open" ? "resolved" : "open")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold disabled:opacity-50 ${
                    m.status === "open" ? "bg-emerald-700 hover:bg-emerald-600 text-white" : "border border-[#2b3550] text-gray-300"
                  }`}
                >
                  {m.status === "open" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                  {m.status === "open" ? "Mark resolved" : "Reopen"}
                </button>
              </div>
            </div>
            <p className="text-xs text-gray-300 whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
