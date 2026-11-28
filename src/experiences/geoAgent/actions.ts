import type { GuideRecommendationAction } from "./types";

export function completedActions(value: unknown): GuideRecommendationAction[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).flatMap<GuideRecommendationAction>(action => {
    if (!action || typeof action !== "object" || Object.keys(action).length !== 4 || action.type !== "start_guide" ||
      action.label !== "Guide me" || typeof action.actionId !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(action.actionId) ||
      !Number.isSafeInteger(action.expiresAt) || action.expiresAt <= 0) return [];
    return [{ type: "start_guide", actionId: action.actionId, label: "Guide me", expiresAt: action.expiresAt }];
  }).slice(0, 1);
}

