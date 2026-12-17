export interface StoredSession { token: string; verified: boolean; conversationId?: string }

export function tokenPayload(token: string): { sub?: string; exp?: number } {
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); }
  catch { return {}; }
}

export function usable(session: StoredSession) {
  return Number(tokenPayload(session.token).exp) * 1000 > Date.now() + 20_000;
}

export class GeoRequestError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}
