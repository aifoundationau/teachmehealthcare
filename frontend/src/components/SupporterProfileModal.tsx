"use client";

import React, { useState } from "react";
import {
  X,
  User,
  Mail,
  Phone,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Heart,
  CreditCard,
  LogOut,
  Edit2,
  Check,
  KeyRound,
  ExternalLink,
  Sparkles,
  Briefcase
} from "lucide-react";
import { UserProfile, logOutUser, saveSupporterToFirestore, APP_TAG } from "@/lib/firebase";
import { apiFetch } from "@/lib/api";
import { writeStorage } from "@/lib/storage";
import {
  MAX_CONTRIBUTION_AUD,
  MIN_CONTRIBUTION_AUD,
  audToUsd,
  formatAud,
  formatUsd,
  parseWholeAmount,
} from "@/lib/money";
import { useCurrency } from "@/lib/useCurrency";
import { AudPrice, CurrencyDisclaimer } from "@/components/AudPrice";

interface SupporterProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  onUserUpdate: (updatedUser: UserProfile) => void;
  onLogOut: () => void;
  focusPayment?: boolean;
}

export default function SupporterProfileModal({
  isOpen,
  onClose,
  user,
  onUserUpdate,
  onLogOut,
  focusPayment = true,
}: SupporterProfileModalProps) {
  const [activeTab, setActiveTab] = useState<"payment" | "details">("payment");
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(user.fullName || "");
  const [profession, setProfession] = useState(user.profession || "");
  const [phoneNumber, setPhoneNumber] = useState(user.phoneNumber || "");
  const [address, setAddress] = useState(user.address || "");
  const [comments, setComments] = useState(user.comments || "");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setSaveError(null);
      setActiveTab(focusPayment ? "payment" : "details");
      // If navigating to details and profession is not provided, start in edit mode to prompt entry
      setIsEditing(!focusPayment && (!user.profession || !user.phoneNumber));
      setFullName(user.fullName || "");
      setProfession(user.profession || "");
      setPhoneNumber(user.phoneNumber || "");
      setAddress(user.address || "");
      setComments(user.comments || "");
    }
  }, [isOpen, focusPayment, user]);

  // Stripe contribution state. Amounts are whole AUD; a fractional custom amount is rounded up.
  const [selectedAmount, setSelectedAmount] = useState<number>(25);
  const [customAmount, setCustomAmount] = useState<string>("");
  const [isStripeLoading, setIsStripeLoading] = useState(false);
  const [stripeMessage, setStripeMessage] = useState<string | null>(null);
  const currency = useCurrency();

  if (!isOpen) return null;

  const customWhole = parseWholeAmount(customAmount);
  const contributionAud = customAmount.trim() ? customWhole : selectedAmount;
  const customWasRounded = customWhole !== null && customWhole !== Number(customAmount.trim());

  const handleSaveDetails = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await apiFetch("/auth/me", {
        method: "PUT",
        body: JSON.stringify({
          full_name: fullName,
          profession: profession,
          phone_number: phoneNumber,
          address: address,
          comments: comments,
        }),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => null);
        console.warn("Profile save rejected:", res.status, error?.detail);
        // Nothing was saved: keep the form open so the details can be fixed or the save retried.
        if (res.status === 401) {
          setSaveError("Your sign-in has expired. Please log out and sign in again, then save your details.");
        } else if (res.status < 500) {
          setSaveError(
            typeof error?.detail === "string" ? error.detail : "Some details are invalid. Please check and try again."
          );
        } else {
          setSaveError("Your details couldn't be saved right now. Please try again in a moment.");
        }
        return;
      }

      if (user.firebaseUid) {
        saveSupporterToFirestore(user.firebaseUid, {
          email: user.email,
          fullName,
          profession,
          phoneNumber,
          address,
          comments,
        });
      }

      const updated: UserProfile = {
        ...user,
        fullName,
        profession,
        phoneNumber,
        address,
        comments,
      };
      writeStorage("tmh_user", JSON.stringify(updated));
      onUserUpdate(updated);
      setIsEditing(false);
    } catch (err) {
      console.error("Failed to update profile:", err);
      setSaveError("Couldn't reach the server. Please check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStripeContribution = async () => {
    const amount = contributionAud;
    if (amount === null || amount < MIN_CONTRIBUTION_AUD || amount > MAX_CONTRIBUTION_AUD) {
      setStripeMessage(
        `Please enter a whole-dollar amount between ${formatAud(MIN_CONTRIBUTION_AUD)} and ${formatAud(MAX_CONTRIBUTION_AUD)}.`
      );
      return;
    }

    setIsStripeLoading(true);
    setStripeMessage(null);
    try {
      const response = await apiFetch("/supporter/create-checkout-session", {
        method: "POST",
        body: JSON.stringify({
          amount_aud: amount,
          currency: "aud",
          supporter_name: user.fullName,
          supporter_email: user.email,
          comments: `TeachMeHealth LMS Supporter contribution by ${user.fullName}`,
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(
          typeof error?.detail === "string" ? error.detail : "Unable to create Stripe checkout session"
        );
      }

      const data = await response.json();
      if (data.checkout_url) {
        window.location.href = data.checkout_url;
      } else {
        setStripeMessage("Payment session created successfully (Test Mode).");
      }
    } catch (err: any) {
      setStripeMessage(err.message || "Failed to initiate Stripe contribution.");
    } finally {
      setIsStripeLoading(false);
    }
  };

  const handleLogout = async () => {
    await logOutUser();
    onLogOut();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-[#121a24] border border-[#253346] rounded-xl shadow-2xl overflow-hidden text-gray-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e293b] bg-[#182230]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-base shadow">
              {user.fullName ? user.fullName[0].toUpperCase() : "S"}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-white">{user.fullName || "Supporter"}</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-900/60 text-emerald-300 border border-emerald-700/50 font-medium flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-emerald-400" />
                  {user.role ? user.role.toUpperCase() : "SUPPORTER"}
                </span>
                {user.profession && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-700/60 font-medium flex items-center gap-1">
                    <Briefcase className="w-2.5 h-2.5 text-cyan-400" />
                    {user.profession}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400">{user.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-[#253346] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 p-1.5 bg-[#0d131d] border-b border-[#1e293b] text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab("payment")}
            className={`py-2 rounded-md transition-all flex items-center justify-center gap-1.5 ${
              activeTab === "payment"
                ? "bg-rose-950/70 text-rose-300 shadow-sm border border-rose-500/40 font-semibold"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            <Heart className="w-3.5 h-3.5 fill-rose-500/40 text-rose-400" />
            Support Payment Gateway
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`py-2 rounded-md transition-all flex items-center justify-center gap-1.5 ${
              activeTab === "details"
                ? "bg-[#1f2d40] text-blue-400 shadow-sm border border-blue-500/20 font-semibold"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            <User className="w-3.5 h-3.5 text-blue-400" />
            Supporter Details & Scope
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          {activeTab === "payment" ? (
            /* ================= SUPPORT TEACH ME HEALTHCARE PAYMENT GATEWAY ================= */
            <div className="space-y-4">
              {/* Active Supporter Status Card */}
              <div className="p-3 bg-gradient-to-r from-emerald-950/60 to-blue-950/40 border border-emerald-600/40 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-semibold text-white text-xs block">
                      Registered Supporter: {user.fullName}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {user.email} &bull; Tag: <strong className="text-cyan-400 font-mono">{APP_TAG}</strong>
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-900/60 text-emerald-300 border border-emerald-700/50 text-[10px] font-semibold">
                  ACTIVE SUPPORTER
                </span>
              </div>

              {/* Stripe Supporter Payment Gateway Box */}
              <div className="p-5 bg-gradient-to-br from-[#182230] to-[#1a233a] border border-[#253346] rounded-xl space-y-4 shadow-lg ring-1 ring-rose-500/30">
                <div className="flex items-center justify-between border-b border-[#253346] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30 shadow-inner">
                      <Heart className="w-5 h-5 fill-rose-500/50" />
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-sm">Support Teach Me Healthcare</h4>
                      <p className="text-[11px] text-rose-300/80">
                        Official Supporter Payment Gateway &bull; Powered by Stripe
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-black/40 border border-[#253346] text-cyan-400">
                    AUD$
                  </span>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed">
                  Your contribution directly funds open medical imaging educational servers, AI diagnostic simulators, and learning bandwidth for healthcare students in remote and regional communities.
                </p>

                <div className="grid grid-cols-4 gap-2 pt-1">
                  {[10, 25, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setSelectedAmount(amt);
                        setCustomAmount("");
                      }}
                      className={`py-2 rounded-lg font-bold text-xs border transition-all ${
                        selectedAmount === amt && !customAmount
                          ? "bg-rose-600 text-white border-rose-500 shadow-md scale-[1.02]"
                          : "bg-[#121a24] text-gray-300 border-[#253346] hover:border-gray-400"
                      }`}
                    >
                      <AudPrice aud={amt} currency={currency} audClassName="font-bold" />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={MIN_CONTRIBUTION_AUD}
                    max={MAX_CONTRIBUTION_AUD}
                    step={1}
                    placeholder="Custom whole amount (AUD$)"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    aria-label="Custom contribution in whole Australian dollars"
                    className="flex-1 min-w-0 bg-[#121a24] border border-[#253346] rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-rose-500"
                  />
                  <button
                    type="button"
                    onClick={handleStripeContribution}
                    disabled={isStripeLoading}
                    className="py-2 px-5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-lg text-xs transition-all flex items-center gap-2 shadow-lg disabled:opacity-50"
                  >
                    <CreditCard className="w-4 h-4" />
                    {isStripeLoading
                      ? "Redirecting to Stripe..."
                      : contributionAud === null
                        ? "Contribute"
                        : `Contribute ${formatAud(contributionAud)}`}
                  </button>
                </div>

                {customWasRounded && contributionAud !== null && (
                  <p className="text-[11px] text-cyan-300">
                    We only charge whole dollars, so this is rounded up to {formatAud(contributionAud)}.
                  </p>
                )}

                {currency.showUsd && currency.usd && contributionAud !== null && (
                  <p className="text-[11px] text-gray-400">
                    You will be charged{" "}
                    <strong className="text-white">{formatAud(contributionAud)}</strong> (about{" "}
                    {formatUsd(audToUsd(contributionAud, currency.usd.usdPerAud))}; estimate only).
                  </p>
                )}

                <CurrencyDisclaimer currency={currency} />

                {stripeMessage && (
                  <p className="text-[11px] text-amber-300 bg-amber-950/40 p-2.5 rounded border border-amber-800/40">
                    {stripeMessage}
                  </p>
                )}

                <div className="pt-2 border-t border-[#253346]/60 flex items-center justify-between text-[10px] text-gray-500">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    PCI DSS Level 1 Certified &bull; Encrypted Stripe Session
                  </span>
                  <span>100% Tax Deductible Supporter Receipt</span>
                </div>
              </div>
            </div>
          ) : (
            /* ================= REGISTERED PERSONAL DETAILS & ACCOUNT TAB ================= */
            <div className="space-y-4">
              {/* Tag & Security Badges */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-[#182230] border border-[#253346] rounded-lg">
                  <span className="text-[10px] text-gray-400 block mb-0.5">Application Scope</span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                    <span className="font-mono text-xs font-semibold text-blue-300">
                      {APP_TAG}
                    </span>
                  </div>
                </div>
                <div className="p-3 bg-[#182230] border border-[#253346] rounded-lg">
                  <span className="text-[10px] text-gray-400 block mb-0.5">Authentication Security</span>
                  <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Google OAuth 2.0</span>
                  </div>
                </div>
              </div>

              {/* Personal Details Section */}
              <div className="p-4 bg-[#182230] border border-[#253346] rounded-lg space-y-3">
                <div className="flex items-center justify-between border-b border-[#253346] pb-2">
                  <h3 className="font-semibold text-white text-xs flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-blue-400" />
                    Registered Personal Details
                  </h3>
                  {!isEditing ? (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="text-[11px] text-blue-400 hover:text-blue-300 flex items-center gap-1 font-medium"
                    >
                      <Edit2 className="w-3 h-3" /> Edit
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveDetails}
                      disabled={isSaving}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center gap-1 font-medium"
                    >
                      <Check className="w-3 h-3" /> {isSaving ? "Saving..." : "Save"}
                    </button>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-3">
                    {saveError && (
                      <p role="alert" className="text-[11px] text-amber-300 bg-amber-950/40 p-2 rounded border border-amber-800/40">
                        {saveError}
                      </p>
                    )}
                    <div>
                      <label className="text-[10px] text-gray-400 block mb-1">Full Name</label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full bg-[#121a24] border border-[#253346] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                    </div>

                    {/* Profession / Role Field */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] text-gray-300 font-medium flex items-center gap-1.5">
                          <Briefcase className="w-3 h-3 text-cyan-400" />
                          Profession / Medical Role
                        </label>
                        <span className="text-[9px] text-cyan-400">Select or type</span>
                      </div>
                      <input
                        type="text"
                        value={profession}
                        onChange={(e) => setProfession(e.target.value)}
                        placeholder="e.g. Radiologist, Sonographer, Doctor, Medical Student, Nurse..."
                        className="w-full bg-[#121a24] border border-[#253346] rounded px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500 transition-colors shadow-inner"
                      />
                      {/* Popular Quick-Select Profession Badges */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {[
                          "Doctor",
                          "Radiologist",
                          "Sonographer",
                          "Medical Student",
                          "Nurse",
                          "Healthcare Worker",
                          "Educator",
                          "Supporter",
                        ].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setProfession(p)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                              profession.toLowerCase() === p.toLowerCase()
                                ? "bg-cyan-500 text-white shadow-sm ring-1 ring-cyan-300 scale-105"
                                : "bg-[#1f2c3d] text-gray-300 hover:bg-[#28384d] hover:text-white"
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-gray-400 block mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+61 400 000 000"
                        className="w-full bg-[#121a24] border border-[#253346] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-400 block mb-1">Address</label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street, Suburb, Postcode"
                        className="w-full bg-[#121a24] border border-[#253346] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-400 block mb-1">Comments & Notes</label>
                      <textarea
                        rows={2}
                        value={comments}
                        onChange={(e) => setComments(e.target.value)}
                        placeholder="Any medical topics or notes you wish to share..."
                        className="w-full bg-[#121a24] border border-[#253346] rounded px-2.5 py-1.5 text-xs text-white resize-none focus:outline-none focus:border-cyan-500 transition-colors"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="text-gray-400 w-20 shrink-0">Profession:</span>
                      {profession ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 shadow-sm">
                          {profession}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Not provided (click Edit to add)</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="text-gray-400 w-20 shrink-0">Phone:</span>
                      <span className="text-gray-200">{phoneNumber || "Not provided"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="text-gray-400 w-20 shrink-0">Address:</span>
                      <span className="text-gray-200">{address || "Not provided"}</span>
                    </div>
                    <div className="flex items-start gap-2 pt-1 border-t border-[#253346]/60">
                      <MessageSquare className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-gray-400 block">Comments / Shared Details:</span>
                        <span className="text-gray-300 italic">
                          {comments || "No comments shared yet."}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-[#0d131d] border-t border-[#1e293b] flex items-center justify-between">
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
          <span className="text-[11px] text-gray-500 font-mono">
            TeachMeHealth LMS &bull; Tag: {APP_TAG}
          </span>
        </div>
      </div>
    </div>
  );
}
