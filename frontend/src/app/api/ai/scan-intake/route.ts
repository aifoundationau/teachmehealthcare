import { env } from "@/server/env";
import { ApiError, json, route } from "@/server/http";
import { analyzeScanAsPhysician } from "@/server/scanIntakeAgent";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Pre-upload AI Physician scan inspection endpoint.
 * Views the selected scan image as an Attending Physician and returns editable
 * clinical findings before the user confirms the upload.
 */
export const POST = route(async (req) => {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "Expected multipart/form-data with a medical scan file.");
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ApiError(400, "No medical scan image file provided.");
  }

  if (file.size > env.maxUploadMb * 1024 * 1024) {
    throw new ApiError(400, `File too large. Maximum size: ${env.maxUploadMb}MB`);
  }

  const modalityHint = typeof form.get("modality") === "string" ? String(form.get("modality")) : undefined;
  const bodyRegionHint =
    typeof form.get("body_region") === "string" ? String(form.get("body_region")) : undefined;
  const aiModel = typeof form.get("ai_model") === "string" ? String(form.get("ai_model")) : undefined;
  const skipExternalNetwork =
    String(form.get("skip_external_network") ?? "").toLowerCase() === "true";

  const bytes = Buffer.from(await file.arrayBuffer());
  const result = await analyzeScanAsPhysician({
    bytes,
    filename: file.name || "scan.jpg",
    modalityHint,
    bodyRegionHint,
    aiModel,
    skipExternalNetwork,
  });

  return json(result, 200);
});
