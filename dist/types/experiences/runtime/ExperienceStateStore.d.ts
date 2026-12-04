import type { ExperienceLaunchContext } from "../types";
export interface GuideProgress {
    experienceId: string;
    versionId: string;
    currentStepId: string;
    status: "active" | "paused";
    impressionId?: string;
    launchContext?: ExperienceLaunchContext;
    navigationAttempted?: boolean;
    shownRequested?: boolean;
    seenStepIds?: string[];
    completedStepIds?: string[];
    routePath?: string;
    clickPending?: boolean;
}
export declare function readGuideProgress(scope: string): GuideProgress | null;
export declare class ExperienceStateStore {
    private scope;
    constructor(scope?: string);
    private key;
    hasEver(id: string): boolean;
    hasInSession(id: string): boolean;
    markSeen(id: string): void;
    getGuideProgress(): GuideProgress | null;
    setGuideProgress(progress: GuideProgress): void;
    clearGuideProgress(experienceId?: string): void;
}
