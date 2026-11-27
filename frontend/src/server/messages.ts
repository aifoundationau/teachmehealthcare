/** Written messages to the SuperAdmin. Refund requests must be made this way (Terms of Service). */

import { z } from "zod";

import type { SuperadminMessage } from "./db/schema";
import { requiredText } from "./validation";

export const MESSAGE_CATEGORIES = ["refund_request", "billing_question", "general"] as const;
export const MESSAGE_STATUSES = ["open", "resolved"] as const;

/** Seconds a sender must wait between messages. */
export const MESSAGE_COOLDOWN_SECONDS = 60;

export const sendMessageSchema = z.object({
  category: z.enum(MESSAGE_CATEGORIES).default("refund_request"),
  subject: requiredText(3, 200),
  body: requiredText(10, 5000),
});

export const updateMessageSchema = z.object({
  status: z.enum(MESSAGE_STATUSES),
});

export function messageResponse(message: SuperadminMessage) {
  return {
    id: message.id,
    category: message.category,
    subject: message.subject,
    body: message.body,
    status: message.status,
    sender_name: message.senderName,
    sender_email: message.senderEmail,
    created_at: message.createdAt.toISOString(),
    resolved_at: message.resolvedAt?.toISOString() ?? null,
  };
}
