---
name: medical-classroom-intelligence-agent
description: AI Agent skill that extracts medical definitions and clinical conditions from Collaborative Classroom discussions, scours reputable clinical sources for definitions, locates geolocation-matched Local Regional News closest to the user, and retrieves the best-quality Worldwide Academic Research Articles independent of geolocation across all MCP-capable models (Gemini 3.5 Flash, Gemini 3.5 Flash-Lite, Claude Haiku 4.5, gpt-6-luna, Gemini 3.8 Flash).
---

# Medical Classroom Intelligence Agent (`medical-classroom-intelligence-agent`)

## Purpose & Architecture
This AI Agent skill monitors the Collaborative Classroom transcript and active clinical case context to deliver a three-pillar clinical intelligence pipeline:

1. **Classroom Medical Definition Extraction (`extractedDefinitions`)**
   - Scans classroom messages (Physician, Teacher, Student) and scan metadata (`modality`, `finding`, `clinicalSummary`) for medical terminology, radiological signs, anatomical landmarks, pathophysiological mechanisms, and clinical procedures.
   - Maps each term to authoritative clinical definitions grounded in **NCBI MeSH / StatPearls**, **RANZCR Clinical Guidelines**, **ACR Appropriateness Criteria**, **WHO Clinical Compendium**, and **Merck Manual Professional**.
   - Records `mentionedBy` (speaker attribution) and provides verified external reference links (`sourceUrl`).

2. **Local Regional News (`regionalNews`) — Geolocation-Grounded**
   - Strictly uses the user's configured geolocation (`suburb`, `state`, `postcode`, `country`, `latitude`, `longitude`) from `GeolocationModal` / `GeoSettings`.
   - Scours reputable regional health bulletins and Google News Health RSS feeds for articles about the extracted medical definitions and conditions **closest to the user's suburb/region/country**.
   - Falls back deterministically to localized clinical epidemiology and state/regional health authority dispatches anchored to `${suburb}, ${state}` so the panel is always reliable.

3. **Academic Research Articles (`academicArticles`) — Worldwide Best Quality (Not Geolocation-Bound)**
   - **Never** filters or biases by user geolocation (`suburb`, `state`, `country` are strictly excluded from academic queries).
   - Queries worldwide peer-reviewed biomedical databases (**NCBI PubMed E-Utilities** `esearch`/`efetch` and **Google Scholar**), prioritizing high-impact journals (*The Lancet*, *The Lancet Neurology*, *NEJM*, *European Respiratory Journal*, *Chest*, *British Journal of Radiology*, *Respiratory Research*) and recent clinical evidence.
   - Falls back deterministically to verified peer-reviewed PubMed records with PMIDs/DOIs when external endpoints are throttled or offline.

---

## Multi-Model MCP Compatibility
- Compatible with: `gemini-3.5-flash` (default), `gemini-3.5-flash-lite`, `claude-haiku-4.5`, `gpt-6-luna`, `gemini-3.8-flash`.
- Uses deterministic lexicon matching as the primary zero-latency anchor, augmented by schema-locked JSON generation (`additionalProperties: false`) when a model API key is configured.
- Includes mandatory educational safety boundary: never issues definitive clinical diagnoses.

---

## Strict JSON Contract (`additionalProperties: false`)

### Request (`POST /api/ai/classroom-agent`)
```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["messages", "geolocation"],
  "properties": {
    "messages": {
      "type": "array",
      "minItems": 1,
      "maxItems": 50,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["senderName", "role", "message"],
        "properties": {
          "senderName": { "type": "string", "minLength": 1, "maxLength": 120 },
          "role": { "type": "string", "enum": ["Physician", "Teacher", "Student"] },
          "message": { "type": "string", "minLength": 1, "maxLength": 2000 }
        }
      }
    },
    "scanContext": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "id": { "type": "string", "maxLength": 120 },
        "title": { "type": "string", "maxLength": 255 },
        "modality": { "type": "string", "maxLength": 64 },
        "finding": { "type": "string", "maxLength": 500 },
        "bodyRegion": { "type": "string", "maxLength": 255 },
        "clinicalSummary": { "type": "string", "maxLength": 2000 },
        "researchQuery": { "type": "string", "maxLength": 500 }
      }
    },
    "geolocation": {
      "type": "object",
      "additionalProperties": false,
      "required": ["suburb", "state", "country"],
      "properties": {
        "suburb": { "type": "string", "minLength": 1, "maxLength": 100 },
        "state": { "type": "string", "minLength": 1, "maxLength": 60 },
        "postcode": { "type": "string", "maxLength": 16 },
        "country": { "type": "string", "minLength": 1, "maxLength": 100 },
        "latitude": { "type": ["number", "null"], "minimum": -90, "maximum": 90 },
        "longitude": { "type": ["number", "null"], "minimum": -180, "maximum": 180 }
      }
    },
    "aiModel": {
      "type": "string",
      "enum": ["gemini-3.5-flash", "gemini-3.5-flash-lite", "claude-haiku-4.5", "gpt-6-luna", "gemini-3.8-flash"]
    },
    "skipExternalNetwork": { "type": "boolean" }
  }
}
```
