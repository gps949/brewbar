import type { AiAnalysisKind } from "@brewbar/shared";
import type { LlmMessage } from "./client.ts";

const SYSTEM =
  "You are a concise assistant inside brewbar, a macOS package-manager GUI. Analyze the provided data and give practical, safe recommendations. Be specific and brief.";

/** Kind-specific instruction prepended to the embedded context. */
const INSTRUCTIONS: Record<Exclude<AiAnalysisKind, "freeform">, string> = {
  disk: "These are the largest installed packages by disk usage. Identify what's likely safe to remove and what to keep, and estimate reclaimable space.",
  security:
    "These are known CVE findings for installed packages. Prioritize by severity and recommend specific upgrade/remediation steps.",
  deps: "This package and its dependency/dependent info is given. Explain why it's installed and whether it's safe to remove.",
  alternatives: "Suggest modern, well-maintained alternatives to this package, with one-line tradeoffs each.",
  version: "These packages are outdated. Advise which to upgrade first and flag any risky major-version bumps.",
};

/** Build the {system, user} message pair for a given analysis kind. */
export function buildPrompt(kind: AiAnalysisKind, context: unknown, question?: string): LlmMessage {
  const data = JSON.stringify(context);
  if (kind === "freeform") {
    const q = question?.trim() || "Analyze the provided data.";
    return { system: SYSTEM, user: `${q}\n\nBackground data:\n${data}` };
  }
  return { system: SYSTEM, user: `${INSTRUCTIONS[kind]}\n\nData:\n${data}` };
}
