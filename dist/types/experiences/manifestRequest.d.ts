import type { ExperienceSession } from "./runtimeInterfaces";
export interface InitialManifest {
    url: string;
    response: Promise<Response>;
}
export declare function manifestRequestUrl(apiBase: string, siteId: string, session: ExperienceSession, trigger?: string): string;
export declare function requestManifest(url: string, signal?: AbortSignal): Promise<Response>;
