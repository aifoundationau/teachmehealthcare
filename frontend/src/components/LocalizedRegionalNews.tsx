"use client";

import React, { useState } from "react";
import { Newspaper, X, ExternalLink, Calendar, ShieldAlert, MapPin, Sparkles } from "lucide-react";
import { RegionalNewsArticle } from "@/lib/medicalData";
import type { MedicalDefinitionItem } from "@/lib/classroomAgentTypes";

interface LocalizedRegionalNewsProps {
  articles: RegionalNewsArticle[];
  suburb: string;
  state: string;
  country?: string;
  activeCondition?: string;
  extractedDefinitions?: MedicalDefinitionItem[];
  isAgentSyncing?: boolean;
}

export default function LocalizedRegionalNews({
  articles,
  suburb,
  state,
  country = "Australia",
  activeCondition,
  extractedDefinitions = [],
  isAgentSyncing = false,
}: LocalizedRegionalNewsProps) {
  const [activeArticle, setActiveArticle] = useState<RegionalNewsArticle | null>(null);

  const resolveSourceUrl = (item: RegionalNewsArticle): string =>
    item.url ||
    `https://news.google.com/search?q=${encodeURIComponent(`${item.title} ${item.source} ${suburb} ${state}`)}&hl=en`;

  return (
    <div
      data-agent-id="local-regional-news-panel"
      data-testid="local-regional-news-panel"
      className="flex flex-col bg-[#101722] rounded-xl border border-[#1b2636] shadow-md overflow-hidden text-xs"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#141d2b] border-b border-[#1b2636] flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold text-white tracking-wide uppercase text-[11px] sm:text-xs">
              LOCAL REGIONAL NEWS
            </h2>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/50 text-cyan-300 text-[9px] font-mono">
              <MapPin className="w-2.5 h-2.5" />
              {suburb}, {state}
            </span>
          </div>
          <div className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span>Closest to your geolocation ({country})</span>
            {activeCondition && (
              <span className="text-emerald-400 font-medium flex items-center gap-1">
                &bull; <Sparkles className="w-2.5 h-2.5" /> {activeCondition}
              </span>
            )}
          </div>
        </div>
        <Newspaper className={`w-4 h-4 shrink-0 ${isAgentSyncing ? "text-amber-400 animate-pulse" : "text-cyan-400/70"}`} />
      </div>

      {/* Matched classroom definitions context strip */}
      {extractedDefinitions.length > 0 && (
        <div className="px-3 py-1.5 bg-[#0c131e] border-b border-[#1b2636] flex items-center gap-1.5 flex-wrap text-[9px]">
          <span className="text-gray-400 font-medium">Classroom Terms Scoured:</span>
          {extractedDefinitions.slice(0, 3).map((def) => (
            <span
              key={def.id}
              className="px-1.5 py-0.5 rounded bg-[#141d2b] border border-[#223145] text-cyan-300 font-mono"
            >
              {def.term}
            </span>
          ))}
        </div>
      )}

      {/* Articles List */}
      <div className="p-3 space-y-3 flex-1 overflow-y-auto min-h-[180px]">
        {articles.map((item) => (
          <div
            key={item.id}
            data-agent-id={`regional-news-card-${item.id}`}
            data-testid={`regional-news-card-${item.id}`}
            className="p-2.5 rounded-lg bg-[#141d2b]/60 border border-[#1d293d] hover:border-cyan-500/40 transition-colors flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-white text-[11px] leading-snug group-hover:text-cyan-300 transition-colors">
                  {item.title}
                </h3>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#182332] text-cyan-300 border border-cyan-800/40 font-mono shrink-0">
                  {item.region}
                </span>
              </div>
              <p className="text-gray-400 text-[10px] mt-1 leading-relaxed line-clamp-2">
                {item.excerpt}
              </p>
            </div>

            <div className="flex items-center justify-between mt-2 pt-1 border-t border-[#1b2636]/60 gap-2">
              <span className="text-[9px] text-gray-500 font-mono truncate">{item.source}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={resolveSourceUrl(item)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-agent-id={`regional-news-source-${item.id}`}
                  data-testid={`regional-news-source-${item.id}`}
                  aria-label={`Open external source for ${item.title}`}
                  className="px-2 py-0.5 rounded bg-[#182332] hover:bg-[#202e42] text-emerald-300 hover:text-emerald-200 border border-emerald-800/40 text-[10px] font-medium transition-colors flex items-center gap-1"
                  title={`Open external source: ${item.source}`}
                >
                  <span>Source</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
                <button
                  type="button"
                  data-agent-id={`regional-news-read-${item.id}`}
                  data-testid={`regional-news-read-${item.id}`}
                  aria-label={`Read regional news article ${item.title}`}
                  onClick={() => setActiveArticle(item)}
                  className="px-2 py-0.5 rounded bg-[#182332] hover:bg-cyan-600 hover:text-white text-cyan-400 border border-cyan-800/40 text-[10px] font-medium transition-colors"
                >
                  [Read]
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Full Article Reader Modal */}
      {activeArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg bg-[#101722] border border-[#223145] rounded-xl shadow-2xl overflow-hidden text-gray-200 flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#141d2b] border-b border-[#1b2636]">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-semibold text-white uppercase tracking-wider">
                  Local Regional Medical Dispatch
                </span>
              </div>
              <button
                type="button"
                aria-label="Close regional article modal"
                onClick={() => setActiveArticle(null)}
                className="p-1 rounded text-gray-400 hover:text-white hover:bg-[#1f2b3e] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-3 text-xs leading-relaxed">
              <h2 className="text-sm font-bold text-white leading-tight">
                {activeArticle.title}
              </h2>
              <div className="flex items-center gap-3 text-[10px] text-gray-400 pb-2 border-b border-[#1b2636] flex-wrap">
                <span className="px-1.5 py-0.5 rounded bg-[#182332] text-cyan-400 font-mono text-[9px] border border-cyan-800/40">
                  {activeArticle.region}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-gray-500" />
                  {activeArticle.date}
                </span>
                <span className="text-gray-400 font-mono">{activeArticle.source}</span>
              </div>
              <p className="text-gray-300 text-xs leading-relaxed whitespace-pre-line bg-[#0b1017] p-3.5 rounded-lg border border-[#1b2636]">
                {activeArticle.fullContent}
              </p>
              <div className="p-2.5 rounded bg-cyan-950/40 border border-cyan-800/40 text-cyan-300 text-[11px]">
                <span className="font-semibold block mb-0.5">Clinical Relevance near {suburb}, {state}:</span>
                Correlate these regional clinical bulletins with your collaborative classroom definitions and diagnostic scan findings.
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-2.5 bg-[#0b1017] border-t border-[#1b2636] flex items-center justify-between gap-2">
              <a
                href={resolveSourceUrl(activeArticle)}
                target="_blank"
                rel="noopener noreferrer"
                data-agent-id="regional-news-modal-source-link"
                data-testid="regional-news-modal-source-link"
                className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-medium"
              >
                <span>Open External Source ({activeArticle.source})</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="px-4 py-1.5 bg-[#182332] hover:bg-[#223145] text-white rounded text-xs font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
