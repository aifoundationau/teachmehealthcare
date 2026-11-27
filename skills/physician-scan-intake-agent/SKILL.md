---
name: physician-scan-intake-agent
description: Pre-upload AI Physician Scan Analysis Agent skill that visually inspects newly selected medical scans, adopts an Attending Diagnostic Physician persona to gather radiological findings, suggests modality/body-region/title metadata, and populates an editable clinical description so the clinician can review and edit before confirming upload across all MCP-capable models (Gemini 3.5 Flash, Gemini 3.5 Flash-Lite, Claude Haiku 4.5, gpt-6-luna, Gemini 3.8 Flash).
---

# Physician Scan Intake Agent (`physician-scan-intake-agent`)

## Purpose & Workflow
When a clinician selects or drops a medical scan in `UploadScanModal.tsx`, this agent performs a pre-upload multimodal inspection **before** publication:

1. **Image Validation & Privacy Safety:** Verifies readable JPEG, PNG, or WebP bytes using `sharp` and extracts non-identifying image dimensions without persisting PHI.
2. **Attending Physician Visual Reasoning:** Adopts an Attending Diagnostic Physician / Radiologist persona to examine densities, lucencies, anatomical landmarks, alignment, soft tissue planes, and pathological patterns.
3. **Structured Pre-Fill for Human-in-the-Loop (HITL) Editing:**
   - Returns `suggestedTitle`, `suggestedModality`, `suggestedBodyRegion`, `visualFindings`, and `physicianDescription`.
   - Populates the editable `Clinical Description & Findings` textarea in `UploadScanModal.tsx` so the user can review, modify, or expand the description before confirming `"Upload & Publish"`.
4. **Deterministic Fallback:** When `GEMINI_API_KEY` is unconfigured or offline, generates a structured physician-style draft from scan metadata and filename cues so the workflow remains 100% reliable.

---

## Multi-Model MCP Compatibility
- Compatible with `gemini-3.5-flash` (default), `gemini-3.5-flash-lite`, `claude-haiku-4.5`, `gpt-6-luna`, and `gemini-3.8-flash`.
- Strict output schema validation (`additionalProperties: false`).
- Mandatory educational disclaimer attached to every response.
