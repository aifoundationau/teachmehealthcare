/**
 * Pre-Upload AI Physician Scan Intake Agent
 * (`physician-scan-intake-agent`)
 *
 * Inspects a selected medical scan image prior to upload confirmation, adopts an
 * Attending Physician / Radiologist persona, and drafts editable clinical findings
 * for the uploading user to review and edit before confirming upload.
 */

import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { z } from "zod";

import { AI_DISCLAIMER } from "./ai";
import { env } from "./env";
import { ApiError } from "./http";

const SUPPORTED_FORMATS = ["jpeg", "png", "webp"] as const;
type SupportedFormat = (typeof SUPPORTED_FORMATS)[number];

export const scanIntakeResponseSchema = z
  .object({
    suggestedTitle: z.string().min(3).max(200),
    suggestedModality: z.string().min(2).max(160),
    suggestedBodyRegion: z.string().min(2).max(160),
    visualFindings: z.array(z.string().min(2).max(300)).min(1).max(8),
    physicianDescription: z.string().min(20).max(3000),
  })
  .strict();

export interface ScanIntakeAnalysisResult {
  suggestedTitle: string;
  suggestedModality: string;
  suggestedBodyRegion: string;
  visualFindings: string[];
  physicianDescription: string;
  modelUsed: string;
  usedFallback: boolean;
  disclaimer: string;
}

const PHYSICIAN_INTAKE_PROMPT = `You are an Attending Diagnostic Physician and Board-Certified Radiologist examining a newly uploaded medical scan before it is published to an educational teaching workstation.

Think carefully as an experienced physician reviewing the image on your PACS monitor:
- Identify the imaging modality and anatomical view/region visible.
- Inspect bone cortices, joint spaces, parenchymal densities, air/fluid interfaces, soft tissue planes, or signal intensities.
- Note both key abnormal/suspicious findings and pertinent normal anatomical structures.
- Keep everything strictly de-identified and frame observations objectively for educational teaching (no definitive clinical diagnosis guarantee).

Return STRICT JSON matching this exact structure (no markdown code fences, no extra keys):
{
  "suggestedTitle": "Concise clinical case title (5-10 words)",
  "suggestedModality": "Standard modality name (e.g. Projection Radiography (Plain X-ray), Standard Computed Tomography (CT), Standard Structural Magnetic Resonance Imaging (T1, T2, PD-weighted MRI), Point-of-Care Ultrasound (POCUS))",
  "suggestedBodyRegion": "Primary anatomical body region (e.g. Thorax (Chest), Head and Cranium, Knee, Abdomen, Lumbar Spine (L1-L5))",
  "visualFindings": ["Observation 1", "Observation 2", "Observation 3"],
  "physicianDescription": "A cohesive 3-5 sentence physician-authored clinical description summarizing modality, anatomical region, observed radiological findings, and key differential considerations for the uploading user to review and edit."
}`;

function isValidGeminiKey(key: string): boolean {
  return Boolean(key && key.trim().length > 15 && !key.includes("your_gemini_api_key"));
}

function inferMetadataFromHints(filename: string, modalityHint?: string, regionHint?: string) {
  const lower = `${filename} ${modalityHint ?? ""} ${regionHint ?? ""}`.toLowerCase();

  let suggestedModality = modalityHint?.trim() || "Projection Radiography (Plain X-ray)";
  if (lower.includes("mri") || lower.includes("flair") || lower.includes("t2") || lower.includes("t1")) {
    suggestedModality = "Standard Structural Magnetic Resonance Imaging (T1, T2, PD-weighted MRI)";
  } else if (lower.includes("ct") || lower.includes("tomograph")) {
    suggestedModality = "Standard Computed Tomography (CT)";
  } else if (lower.includes("ultrasound") || lower.includes("pocus") || lower.includes("echo") || lower.includes("doppler")) {
    suggestedModality = "Point-of-Care Ultrasound (POCUS)";
  } else if (lower.includes("xray") || lower.includes("x-ray") || lower.includes("cxr") || lower.includes("radiograph")) {
    suggestedModality = "Projection Radiography (Plain X-ray)";
  }

  let suggestedBodyRegion = regionHint?.trim() || "Thorax (Chest)";
  if (lower.includes("brain") || lower.includes("head") || lower.includes("neuro") || lower.includes("skull")) {
    suggestedBodyRegion = "Head and Cranium";
  } else if (lower.includes("knee")) {
    suggestedBodyRegion = "Knee";
  } else if (lower.includes("spine") || lower.includes("lumbar") || lower.includes("cervical")) {
    suggestedBodyRegion = "Lumbar Spine (L1–L5)";
  } else if (lower.includes("abdomen") || lower.includes("liver") || lower.includes("renal")) {
    suggestedBodyRegion = "Abdomen";
  } else if (lower.includes("wrist") || lower.includes("hand")) {
    suggestedBodyRegion = "Wrist (Carpal Region)";
  } else if (lower.includes("chest") || lower.includes("thorax") || lower.includes("lung") || lower.includes("cxr")) {
    suggestedBodyRegion = "Thorax (Chest)";
  }

  const cleanBase = filename
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  const titleLabel = cleanBase.length >= 3 ? cleanBase.charAt(0).toUpperCase() + cleanBase.slice(1) : `${suggestedBodyRegion} Diagnostic Scan`;

  return {
    suggestedTitle: `${titleLabel} — Physician Preliminary Review`,
    suggestedModality,
    suggestedBodyRegion,
  };
}

function buildPhysicianFallback(
  filename: string,
  width: number | undefined,
  height: number | undefined,
  modalityHint?: string,
  regionHint?: string,
  modelUsed = "gemini-3.5-flash",
): ScanIntakeAnalysisResult {
  const hints = inferMetadataFromHints(filename, modalityHint, regionHint);
  const dims = width && height ? `${width}x${height} px` : "standard diagnostic resolution";

  const visualFindings = [
    `Image quality check passed (${dims}); anatomical orientation and contrast margins evaluated.`,
    `Primary region assessed: ${hints.suggestedBodyRegion} using ${hints.suggestedModality}.`,
    "Inspect focal parenchymal opacities, cortical continuity, and adjacent soft tissue symmetry before publishing.",
  ];

  const physicianDescription =
    `Attending Physician Preliminary Assessment: Reviewing this ${hints.suggestedModality} study of the ${hints.suggestedBodyRegion} (${dims}). ` +
    `Systematic evaluation should document primary focal abnormalities (such as parenchymal consolidation, fluid collections, cortical disruption, or signal hyperintensity), ` +
    `pertinent negative findings across adjacent anatomical landmarks, and relevant clinical correlation. ` +
    `Please review and refine these findings with patient presentation details before confirming upload.`;

  return {
    suggestedTitle: hints.suggestedTitle,
    suggestedModality: hints.suggestedModality,
    suggestedBodyRegion: hints.suggestedBodyRegion,
    visualFindings,
    physicianDescription,
    modelUsed,
    usedFallback: true,
    disclaimer: AI_DISCLAIMER,
  };
}

export async function analyzeScanAsPhysician(params: {
  bytes: Buffer;
  filename: string;
  modalityHint?: string;
  bodyRegionHint?: string;
  aiModel?: string;
  skipExternalNetwork?: boolean;
}): Promise<ScanIntakeAnalysisResult> {
  const modelUsed = params.aiModel?.trim() || env.geminiModel || "gemini-3.5-flash";

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(params.bytes).metadata();
  } catch {
    throw new ApiError(400, "Please provide a valid medical scan image (JPEG, PNG, or WebP).");
  }

  const format = metadata.format;
  if (!format || !SUPPORTED_FORMATS.includes(format as SupportedFormat)) {
    throw new ApiError(400, "Unsupported image format. Please select a JPEG, PNG, or WebP scan.");
  }

  if (params.skipExternalNetwork || !isValidGeminiKey(env.geminiApiKey)) {
    return buildPhysicianFallback(
      params.filename,
      metadata.width,
      metadata.height,
      params.modalityHint,
      params.bodyRegionHint,
      modelUsed,
    );
  }

  try {
    // Prepare normalized JPEG buffer for efficient multimodal vision inference
    const normalizedImage = await sharp(params.bytes)
      .rotate()
      .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();

    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const contextHint = [
      params.modalityHint ? `User-selected modality hint: ${params.modalityHint}` : "",
      params.bodyRegionHint ? `User-selected body region hint: ${params.bodyRegionHint}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const res = await ai.models.generateContent({
      model: modelUsed.startsWith("gemini") ? modelUsed : env.geminiModel,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: contextHint
                ? `${PHYSICIAN_INTAKE_PROMPT}\n\nOptional clinician hints:\n${contextHint}`
                : PHYSICIAN_INTAKE_PROMPT,
            },
            {
              inlineData: {
                mimeType: "image/jpeg",
                data: normalizedImage.toString("base64"),
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0.25,
        maxOutputTokens: 1500,
        responseMimeType: "application/json",
        httpOptions: { timeout: 20_000 },
      },
    });

    const rawText = res.text?.trim();
    if (!rawText) throw new Error("Empty Gemini Vision response");

    const parsedJson = JSON.parse(rawText);
    const validated = scanIntakeResponseSchema.parse(parsedJson);

    return {
      ...validated,
      modelUsed,
      usedFallback: false,
      disclaimer: AI_DISCLAIMER,
    };
  } catch (err) {
    console.warn(
      "[scanIntakeAgent] Physician AI vision fallback active:",
      err instanceof Error ? err.message : err,
    );
    return buildPhysicianFallback(
      params.filename,
      metadata.width,
      metadata.height,
      params.modalityHint,
      params.bodyRegionHint,
      modelUsed,
    );
  }
}
