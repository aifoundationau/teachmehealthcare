"use client";

import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "./api";
// Importing lib/firebase initialises Firebase, which apiFetch needs to attach the sign-in token.
import { signInWithGooglePopup } from "./firebase";

export interface Account {
  id: number;
  email: string;
  full_name: string;
  role: string;
}

export type AccountState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "signed_in"; account: Account }
  | { status: "error"; message: string };

/**
 * The signed-in account as the server sees it (GET /api/auth/me), for the standalone pages
 * (Pricing, Terms, SuperAdmin inbox). The role here is the one the server enforces.
 */
export function useAccount() {
  const [state, setState] = useState<AccountState>({ status: "loading" });
  const [signInError, setSignInError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch("/auth/me");
      if (res.status === 401 || res.status === 403) {
        setState({ status: "signed_out" });
      } else if (!res.ok) {
        setState({ status: "error", message: "Your account couldn't be loaded right now. Please try again later." });
      } else {
        setState({ status: "signed_in", account: await res.json() });
      }
    } catch {
      setState({ status: "error", message: "Couldn't reach the server. Please check your connection." });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback(async () => {
    setSignInError(null);
    try {
      await signInWithGooglePopup();
      setState({ status: "loading" });
      await refresh();
    } catch (err) {
      setSignInError(err instanceof Error ? err.message : "Sign-in failed.");
    }
  }, [refresh]);

  const isSuperAdmin = state.status === "signed_in" && state.account.role === "superadmin";
  return { state, isSuperAdmin, signIn, signInError, refresh };
}
