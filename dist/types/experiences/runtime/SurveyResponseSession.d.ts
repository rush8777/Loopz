import type { SurveyAnswers } from "../types";
import type { SurveyResume } from "./SurveyRuntime";
type ResponseIdentity = {
    anonymousId: string;
    trackedUserId?: string;
    sessionId: string;
    impressionId: string;
    experienceId: string;
    versionId: string;
};
type State = "submitted" | "abandoned";
export declare class SurveyResponseSession {
    private readonly endpoint;
    private readonly getIdentity;
    private readonly owns;
    private responseId?;
    private resume?;
    private starting?;
    private pending?;
    private saved?;
    private current;
    private closed;
    private terminalPending;
    constructor(endpoint: string, getIdentity: () => Promise<ResponseIdentity>, owns: () => boolean);
    load(): Promise<SurveyResume>;
    private start;
    answer(answers: SurveyAnswers): void;
    progress(answers: SurveyAnswers, currentStepId: string): Promise<void>;
    finish(state: State, answers?: SurveyAnswers, currentStepId?: string | undefined): Promise<void>;
    checkpoint(): Promise<void> | undefined;
    private write;
    private requireOwner;
    private request;
}
export {};
