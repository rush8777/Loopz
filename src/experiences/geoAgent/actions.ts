import type { GuideRecommendationAction, HighlightRecommendationAction } from "./types";

export function completedActions(value: unknown): (GuideRecommendationAction | HighlightRecommendationAction)[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).flatMap<GuideRecommendationAction | HighlightRecommendationAction>(action => {
    if (!action || typeof action !== "object" || Object.keys(action).length !== 4 || typeof action.actionId !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(action.actionId) ||
      !Number.isSafeInteger(action.expiresAt) || action.expiresAt <= 0) return [];
    const base = { actionId: action.actionId, expiresAt: action.expiresAt };
    if (action.type === "start_guide" && action.label === "Guide me") return [{ ...base, type: "start_guide", label: "Guide me" }];
    if (action.type === "highlight_element" && action.label === "Show me where") return [{ ...base, type: "highlight_element", label: "Show me where" }];
    return [];
  }).slice(0, 1);
}
