import type { ToolCallContext, ToolCallResult } from "./agents-call.ts";
import type { Json } from "./agents-client.ts";

export const QA_REVIEW_TOOL_NAMES: ReadonlySet<string> = new Set(["qa_review"]);

export async function callQaReviewTool(args: Json, context: ToolCallContext): Promise<ToolCallResult> {
  const { ok, body } = await context.client.apiResponse("/api/internal/qa-review", { method: "POST", body: JSON.stringify(args) });
  return ok ? { text: String(body.text ?? "") } : { text: String(body.error ?? "The verdict was not recorded. Try again shortly."), isError: true };
}

/** Mounted only on a department's QA bot; the harness takes a verdict only from the turn that was handed the work. */
export const QA_REVIEW_TOOL_DEFINITIONS = [
  {
    name: "qa_review",
    description: "Record your verdict on done work you were handed to check: approved, or sent-back with what to fix (reopens it with the bot that did it).",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        row_id: { type: "string", description: "The work's id from your brief." },
        verdict: { type: "string", enum: ["approved", "sent-back"] },
        reason: { type: "string", maxLength: 2000, description: "sent-back: what to fix." },
        checks: {
          type: "array",
          maxItems: 30,
          items: {
            type: "object",
            additionalProperties: false,
            properties: { text: { type: "string", maxLength: 300 }, state: { type: "string", enum: ["pass", "fail", "todo"] } },
            required: ["text", "state"],
          },
        },
      },
      required: ["verdict"],
    },
  },
];
