import type { AdaptiveTaskAction, GuideRecommendationAction, HighlightRecommendationAction } from "./types";

export function completedActions(value: unknown): (GuideRecommendationAction | HighlightRecommendationAction | AdaptiveTaskAction)[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).flatMap<GuideRecommendationAction | HighlightRecommendationAction | AdaptiveTaskAction>(action => {
    if (!action || typeof action !== "object" || Object.keys(action).length !== 4 || typeof action.actionId !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(action.actionId) ||
      !Number.isSafeInteger(action.expiresAt) || action.expiresAt <= 0) return [];
    const base = { actionId: action.actionId, expiresAt: action.expiresAt };
    if (action.type === "start_guide" && action.label === "Guide me") return [{ ...base, type: "start_guide", label: "Guide me" }];
    if (action.type === "highlight_element" && action.label === "Show me where") return [{ ...base, type: "highlight_element", label: "Show me where" }];
    if (action.type === "start_task" && (action.label === "Guide me through this" || action.label === "Allow Geo to act")) return [{ ...base, type: "start_task", label: action.label }];
    return [];
  }).slice(0, 1);
}
