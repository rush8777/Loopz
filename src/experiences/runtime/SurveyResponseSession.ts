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

type Snapshot = { answers: SurveyAnswers; currentStepId?: string };
type State = "submitted" | "abandoned";

export class SurveyResponseSession {
  private responseId?: string;
  private resume?: SurveyResume;
  private starting?: Promise<SurveyResume>;
  private pending?: Promise<void>;
  private saved?: Snapshot;
  private current: Snapshot = { answers: {} };
  private closed = false;
  private terminalPending = false;

  constructor(
    private readonly endpoint: string,
    private readonly getIdentity: () => Promise<ResponseIdentity>,
    private readonly owns: () => boolean,
  ) {}

  load(): Promise<SurveyResume> {
    if (this.resume) return Promise.resolve(this.resume);
    this.starting ??= this.start().finally(() => { this.starting = undefined; });
    return this.starting;
  }

  private async start(): Promise<SurveyResume> {
    const identity = await this.getIdentity();
    this.requireOwner();
    const response = await this.request(this.endpoint, "POST", identity);
    const data = await response.json() as SurveyResume & { responseId?: string; submittedAt?: string };
    this.requireOwner();
    if (!data.responseId) throw new Error("Survey response was not created.");
    this.responseId = data.responseId;
    this.current = this.saved = { answers: data.answers ?? {}, currentStepId: data.currentStepId };
    this.closed = Boolean(data.submittedAt);
    return this.resume = { ...this.current, closed: this.closed };
  }

  answer(answers: SurveyAnswers): void {
    this.current = { ...this.current, answers };
  }

  progress(answers: SurveyAnswers, currentStepId: string): Promise<void> {
    const snapshot = { answers, currentStepId };
    return this.write(snapshot).then(() => { this.current = snapshot; });
  }

  finish(state: State, answers = this.current.answers, currentStepId = this.current.currentStepId): Promise<void> {
    this.terminalPending = true;
    return this.write({ answers, currentStepId }, state).finally(() => { this.terminalPending = false; });
  }

  checkpoint(): Promise<void> | undefined {
    if (!this.responseId || this.closed || !this.owns()) return;
    if (this.terminalPending) return this.pending;
    if (this.pending) return this.pending.catch(() => {}).then(() => this.checkpoint());
    if (this.saved && JSON.stringify(this.current) !== JSON.stringify(this.saved)) return this.write(this.current);
  }

  private write(snapshot: Snapshot, state?: State): Promise<void> {
    const operation = (this.pending?.catch(() => {}) ?? Promise.resolve()).then(async () => {
      await this.load();
      if (this.closed) return;
      const identity = await this.getIdentity();
      this.requireOwner();
      await this.request(`${this.endpoint}/${encodeURIComponent(this.responseId!)}`, "PATCH", {
        ...identity, ...snapshot, ...(state ? { [state]: true } : {}),
      });
      this.saved = snapshot;
      if (state === "submitted" || state === "abandoned") this.closed = true;
    });
    const settled = operation.finally(() => { if (this.pending === settled) this.pending = undefined; });
    this.pending = settled;
    return settled;
  }

  private requireOwner(): void {
    if (!this.owns()) throw new Error("Survey context changed.");
  }

  private async request(url: string, method: "POST" | "PATCH", data: object): Promise<Response> {
    const body = JSON.stringify(data);
    const options: RequestInit = {
      method, headers: { "Content-Type": "application/json" }, credentials: "omit", body,
      keepalive: body.length <= 16_000, signal: AbortSignal.timeout(12_000),
    };
    const response = await fetch(url, options);
    if (!response.ok) throw new Error("Survey response could not be saved.");
    return response;
  }
}
