import type { ScholarArticleResult } from "@/components/AcademicResearch";
import type { GeoSettings } from "@/lib/geoSettings";
import type { CaseroomMessage, MedicalScanItem } from "@/lib/medicalData";

export type DefinitionCategory =
  | "Condition"
  | "Radiological Sign"
  | "Anatomical Landmark"
  | "Clinical Procedure"
  | "Pathophysiology";

export interface MedicalDefinitionItem {
  id: string;
  term: string;
  category: DefinitionCategory;
  definition: string;
  reputableSource: string;
  sourceUrl: string;
  academicQuery: string;
  mentionedBy: string[];
}

export interface AgentRegionalNewsArticle {
  id: string;
  title: string;
  excerpt: string;
  fullContent: string;
  date: string;
  source: string;
  region: string;
  url: string;
  matchedTerms?: string[];
}

export interface ClassroomFacultyReply {
  senderName: string;
  role: "Physician" | "Teacher";
  avatarColor: string;
  message: string;
}

export interface ClassroomAgentIntelligence {
  activeCondition: string;
  academicQuery: string;
  modelUsed: string;
  extractedDefinitions: MedicalDefinitionItem[];
  regionalNews: AgentRegionalNewsArticle[];
  academicArticles: ScholarArticleResult[];
  academicSource: "pubmed_ncbi" | "google_scholar" | "curated";
  facultyReply?: ClassroomFacultyReply;
  disclaimer: string;
  generatedAt: string;
}

function hashIdempotencyKey(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `tmh-agent-${(hash >>> 0).toString(16)}`;
}

/**
 * Calls `/api/ai/classroom-agent` with deterministic x-idempotency-key and exponential backoff retries.
 */
export async function invokeClassroomAgent(params: {
  messages: CaseroomMessage[];
  scan: MedicalScanItem;
  geoSettings: GeoSettings;
  signal?: AbortSignal;
}): Promise<ClassroomAgentIntelligence> {
  const payload = {
    messages: params.messages.slice(-20).map((m) => ({
      senderName: m.senderName,
      role: m.role,
      message: m.message,
    })),
    scanContext: {
      id: params.scan.id,
      title: params.scan.title,
      modality: params.scan.modality,
      finding: params.scan.finding,
      bodyRegion: params.scan.bodyRegion,
      clinicalSummary: params.scan.clinicalSummary,
      researchQuery: params.scan.researchQuery,
    },
    geolocation: {
      suburb: params.geoSettings.suburb,
      state: params.geoSettings.state,
      postcode: params.geoSettings.postcode,
      country: params.geoSettings.country,
      latitude: params.geoSettings.latitude,
      longitude: params.geoSettings.longitude,
    },
  };

  const bodyString = JSON.stringify(payload);
  const idempotencyKey = hashIdempotencyKey(bodyString);

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch("/api/ai/classroom-agent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": idempotencyKey,
        },
        body: bodyString,
        signal: params.signal,
      });
      if (!res.ok) {
        throw new Error(`Classroom agent failed (${res.status})`);
      }
      return (await res.json()) as ClassroomAgentIntelligence;
    } catch (err) {
      if (params.signal?.aborted) throw err;
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Classroom agent unavailable");
}
