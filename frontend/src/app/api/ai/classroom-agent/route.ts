import {
  classroomAgentRequestSchema,
  runClassroomIntelligenceAgent,
  type ClassroomAgentIntelligence,
} from "@/server/classroomAgent";
import { json, parseJson, route } from "@/server/http";

export const dynamic = "force-dynamic";

const idempotencyCache = new Map<string, { expires: number; data: ClassroomAgentIntelligence }>();

/**
 * Collaborative Classroom Medical Intelligence Agent endpoint.
 * Extracts medical definitions from classroom dialogue, fetches Local Regional News
 * matched to the user's geolocation, and retrieves Worldwide Academic Research Articles
 * independent of geolocation.
 */
export const POST = route(async (req) => {
  const body = await parseJson(req, classroomAgentRequestSchema);

  const idempotencyKey = req.headers.get("x-idempotency-key")?.trim();
  if (idempotencyKey) {
    const cached = idempotencyCache.get(idempotencyKey);
    if (cached && cached.expires > Date.now()) {
      return json(cached.data, 200);
    }
  }

  const intelligence = await runClassroomIntelligenceAgent(body);

  if (idempotencyKey) {
    idempotencyCache.set(idempotencyKey, {
      expires: Date.now() + 30_000,
      data: intelligence,
    });
  }

  return json(intelligence, 200);
});
