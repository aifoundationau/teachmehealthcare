"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  MoreHorizontal,
  Sparkles,
  BookMarked,
  ExternalLink,
  RefreshCw,
  X,
} from "lucide-react";
import { CaseroomMessage, MedicalScanItem } from "@/lib/medicalData";
import { DEFAULT_GEO_SETTINGS, type GeoSettings } from "@/lib/geoSettings";
import {
  invokeClassroomAgent,
  type ClassroomAgentIntelligence,
  type MedicalDefinitionItem,
} from "@/lib/classroomAgentTypes";

interface CollaborativeCaseroomProps {
  scan: MedicalScanItem;
  currentUserName?: string;
  geoSettings?: GeoSettings;
  onIntelligenceUpdate?: (intel: ClassroomAgentIntelligence) => void;
  onSyncingChange?: (syncing: boolean) => void;
}

export default function CollaborativeCaseroom({
  scan,
  currentUserName = "Alex Lee",
  geoSettings = DEFAULT_GEO_SETTINGS,
  onIntelligenceUpdate,
  onSyncingChange,
}: CollaborativeCaseroomProps) {
  const [messages, setMessages] = useState<CaseroomMessage[]>(scan.caseroom);
  const [inputValue, setInputValue] = useState("");
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [isAgentSyncing, setIsAgentSyncing] = useState(false);
  const [extractedDefinitions, setExtractedDefinitions] = useState<MedicalDefinitionItem[]>([]);
  const [selectedDefinition, setSelectedDefinition] = useState<MedicalDefinitionItem | null>(null);
  const replyTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const syncAgent = useCallback(
    async (msgs: CaseroomMessage[], targetScan: MedicalScanItem, geo: GeoSettings) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsAgentSyncing(true);
      onSyncingChange?.(true);
      try {
        const intel = await invokeClassroomAgent({
          messages: msgs,
          scan: targetScan,
          geoSettings: geo,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setExtractedDefinitions(intel.extractedDefinitions);
          onIntelligenceUpdate?.(intel);
        }
        return intel;
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn("[CollaborativeCaseroom] Agent sync fallback:", err);
        }
        return null;
      } finally {
        if (!controller.signal.aborted) {
          setIsAgentSyncing(false);
          onSyncingChange?.(false);
        }
      }
    },
    [onIntelligenceUpdate, onSyncingChange],
  );

  // When scan or geolocation changes, update messages to the active scan and run the intelligence agent
  useEffect(() => {
    setMessages(scan.caseroom);
    setIsAiTyping(false);
    setSelectedDefinition(null);
    void syncAgent(scan.caseroom, scan, geoSettings);

    return () => {
      replyTimers.current.forEach(clearTimeout);
      replyTimers.current = [];
      abortRef.current?.abort();
    };
  }, [
    scan,
    geoSettings.suburb,
    geoSettings.state,
    geoSettings.postcode,
    geoSettings.country,
    syncAgent,
  ]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const userText = inputValue.trim();
    const newMsg: CaseroomMessage = {
      id: `user-${Date.now()}`,
      senderName: currentUserName,
      role: "Student",
      avatarColor: "from-emerald-600 to-teal-600",
      time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      message: userText,
    };

    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    setInputValue("");
    setIsAiTyping(true);

    const intel = await syncAgent(updatedMessages, scan, geoSettings);

    if (intel?.facultyReply) {
      const aiReply: CaseroomMessage = {
        id: `reply-${Date.now()}`,
        senderName: intel.facultyReply.senderName,
        role: intel.facultyReply.role,
        avatarColor: intel.facultyReply.avatarColor,
        time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        message: intel.facultyReply.message,
      };
      setMessages((prev) => [...prev, aiReply]);
      setIsAiTyping(false);
      return;
    }

    // Deterministic fallback pedagogical response if network call failed
    const timer = setTimeout(() => {
      replyTimers.current = replyTimers.current.filter((t) => t !== timer);
      const replyMessage = `Very observant analysis, ${currentUserName}. Keep tracking the clinical symptoms alongside the radiographic consolidation margins.`;
      const aiReply: CaseroomMessage = {
        id: `reply-${Date.now()}`,
        senderName: "Prof. Marcus Vance",
        role: "Teacher",
        avatarColor: "from-amber-600 to-orange-600",
        time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        message: replyMessage,
      };
      setMessages((prev) => [...prev, aiReply]);
      setIsAiTyping(false);
    }, 600);
    replyTimers.current.push(timer);
  };

  return (
    <div
      data-agent-id="collaborative-classroom-panel"
      data-testid="collaborative-classroom-panel"
      className="w-full h-full flex flex-col flex-1 bg-[#101722] rounded-xl border border-[#1b2636] shadow-md overflow-hidden text-xs"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#141d2b] border-b border-[#1b2636]">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <h2 className="font-semibold text-white tracking-wide uppercase text-[11px] sm:text-xs">
            COLLABORATIVE CLASSROOM
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-agent-id="classroom-agent-sync-btn"
            data-testid="classroom-agent-sync-btn"
            aria-label="Sync Medical Definition AI Agent"
            onClick={() => void syncAgent(messages, scan, geoSettings)}
            disabled={isAgentSyncing}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-950/70 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-800/50 text-[10px] font-medium transition-colors disabled:opacity-60"
            title="Scour reputable medical sources, local regional news, and worldwide research"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${isAgentSyncing ? "animate-spin" : ""}`} />
            <span>{isAgentSyncing ? "Scouring..." : "AI Sync"}</span>
          </button>
          <button
            type="button"
            aria-label="Classroom options"
            className="text-gray-400 hover:text-white p-1 rounded hover:bg-[#1f2b3e] transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* AI Agent Picked-Up Medical Definitions Strip */}
      {extractedDefinitions.length > 0 && (
        <div
          data-agent-id="classroom-definitions-bar"
          data-testid="classroom-definitions-bar"
          className="px-3 py-2 bg-[#0c131e] border-b border-[#1b2636] space-y-1.5 shrink-0"
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className="flex items-center gap-1 text-cyan-300 font-semibold">
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>AI Picked-Up Medical Definitions ({extractedDefinitions.length})</span>
            </span>
            <span className="text-gray-500 font-mono text-[9px]">Click term to inspect</span>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-[54px] overflow-y-auto">
            {extractedDefinitions.map((def) => {
              const isSelected = selectedDefinition?.id === def.id;
              return (
                <button
                  key={def.id}
                  type="button"
                  data-agent-id={`definition-pill-${def.id}`}
                  data-testid={`definition-pill-${def.id}`}
                  aria-label={`Inspect medical definition ${def.term}`}
                  onClick={() => setSelectedDefinition(isSelected ? null : def)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors flex items-center gap-1 ${
                    isSelected
                      ? "bg-cyan-600 text-white border-cyan-400"
                      : "bg-[#141d2b] hover:bg-[#1b273a] text-cyan-300 border-cyan-800/50"
                  }`}
                >
                  <BookMarked className="w-2.5 h-2.5 shrink-0" />
                  <span>{def.term}</span>
                </button>
              );
            })}
          </div>

          {selectedDefinition && (
            <div
              data-agent-id="definition-detail-card"
              data-testid="definition-detail-card"
              className="p-2.5 rounded-lg bg-[#131c2a] border border-cyan-700/50 text-[11px] space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-white">{selectedDefinition.term}</span>
                  <span className="ml-2 px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-300 border border-cyan-800/50 text-[9px] font-mono">
                    {selectedDefinition.category}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close definition detail"
                  onClick={() => setSelectedDefinition(null)}
                  className="text-gray-400 hover:text-white p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <p className="text-gray-300 leading-relaxed text-[10px]">
                {selectedDefinition.definition}
              </p>
              <div className="flex items-center justify-between pt-1 border-t border-[#1e2c40] text-[9px] text-gray-400">
                <span>
                  Source: <span className="text-emerald-300">{selectedDefinition.reputableSource}</span>
                </span>
                <a
                  href={selectedDefinition.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:underline flex items-center gap-1"
                >
                  <span>Verify Reference</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Messages List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {messages.map((msg) => {
          const isPhysician = msg.role === "Physician";
          const isTeacher = msg.role === "Teacher";

          return (
            <div key={msg.id} className="flex gap-2.5 items-start">
              {/* User Avatar */}
              <div
                className={`w-7 h-7 rounded-full bg-gradient-to-tr ${msg.avatarColor} flex items-center justify-center text-white font-bold text-[10px] shrink-0 shadow-sm border border-white/10`}
              >
                {msg.senderName
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)}
              </div>

              {/* Message Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                  <span className="font-semibold text-white text-[11px]">{msg.senderName}</span>
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded font-medium ${
                      isPhysician
                        ? "bg-blue-950/80 text-blue-300 border border-blue-800/50"
                        : isTeacher
                        ? "bg-amber-950/80 text-amber-300 border border-amber-800/50"
                        : "bg-emerald-950/80 text-emerald-300 border border-emerald-800/50"
                    }`}
                  >
                    ({msg.role})
                  </span>
                  <span className="text-[10px] text-gray-500 ml-auto">{msg.time}</span>
                </div>
                <p className="text-gray-300 text-[11px] leading-relaxed bg-[#141d2b]/60 p-2 rounded-lg border border-[#1d293d]/50">
                  {msg.message}
                </p>
              </div>
            </div>
          );
        })}

        {isAiTyping && (
          <div className="flex items-center gap-2 text-gray-400 text-[10px] italic pl-9">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce" />
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:0.2s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:0.4s]" />
            <span>Faculty &amp; AI Definition Agent analyzing...</span>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSendMessage} className="p-2.5 bg-[#141d2b] border-t border-[#1b2636]">
        <div className="flex items-center gap-2">
          <input
            type="text"
            data-agent-id="classroom-chat-input"
            data-testid="classroom-chat-input"
            aria-label="Type a clinical message to the collaborative classroom"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Type a message or medical condition to analyze..."
            className="flex-1 bg-[#0b1017] border border-[#223145] rounded-md px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            data-agent-id="classroom-chat-send-btn"
            data-testid="classroom-chat-send-btn"
            aria-label="Send message to collaborative classroom"
            className="px-3 py-1.5 bg-[#1f2b3e] hover:bg-cyan-600 text-gray-300 hover:text-white rounded-md text-xs font-medium border border-[#2d3e58] hover:border-cyan-500 transition-colors flex items-center gap-1 shadow-sm"
          >
            <span>Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}
