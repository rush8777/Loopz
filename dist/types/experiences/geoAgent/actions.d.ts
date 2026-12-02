import type { AdaptiveTaskAction, GuideRecommendationAction, HighlightRecommendationAction } from "./types";
export declare function completedActions(value: unknown): (GuideRecommendationAction | HighlightRecommendationAction | AdaptiveTaskAction)[];
