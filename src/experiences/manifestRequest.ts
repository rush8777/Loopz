import type { ExperienceSession } from "./runtimeInterfaces";
import { readGuideProgress } from "./runtime/ExperienceStateStore";

export interface InitialManifest {
  url: string;
  response: Promise<Response>;
}

export function manifestRequestUrl(apiBase: string, siteId: string, session: ExperienceSession, trigger?: string): string {
  const anonymousId = session.getAnonymousId();
  const userId = session.getIdentifiedUserId();
  const query = new URLSearchParams({ url: location.href, anonymousId, sessionId: session.getSessionId() });
  if (userId) query.set("trackedUserId", userId);
  if (trigger) query.set("trigger", trigger);
  const progress = readGuideProgress(JSON.stringify([siteId, userId ?? anonymousId]));
  if (progress && progress.launchContext?.source !== "geo_agent") {
    query.set("activeGuideId", progress.experienceId);
    query.set("activeGuideVersionId", progress.versionId);
  }
  return `${apiBase}/public/sites/${encodeURIComponent(siteId)}/experiences?${query}`;
}

export function requestManifest(url: string, signal?: AbortSignal): Promise<Response> {
  return fetch(url, { credentials: "omit", signal });
}
