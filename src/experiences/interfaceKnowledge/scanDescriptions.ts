const reasons: Record<string, string> = {
  no_relevant_knowledge: "No relevant product knowledge found. Add or sync public documentation.",
  insufficient_evidence: "Geo found documentation but could not confidently match it to this control.",
  ambiguous_control: "Multiple controls match the evidence. Review the control context.",
  conflicting_evidence: "Product documentation conflicts. Review the sources.",
  retrieval_unavailable: "Knowledge retrieval did not finish. Try again.",
  grounding_rejected: "The suggested description could not be verified against its source.",
  knowledge_not_indexed: "Public knowledge is not indexed. Sync it in Knowledge first.",
};
export const descriptionFailure = (reason?: string) => reasons[reason ?? ""] ?? "Geo couldn’t verify a description. Review or edit it manually.";

export type ScanDescription = {
  id: string;
  label: string;
  role: string;
  container?: string;
  selectors: string[];
  description: string;
  goals?: string[];
  needsDescription: boolean;
  manuallyEdited: boolean;
};

export type ScanSuggestion = {
  id: string;
  description: string;
  semantic: { goals: string[] };
  proof: string;
};

export type ScanExchange = {
  token: string;
  route: string;
  version: number;
  expiresAt: string;
  elements?: ScanDescription[];
};

export class ScanRequestError extends Error {
  constructor(readonly status: number, message: string, readonly retryAfter: number) { super(message); }
}

export function scanDescriptionClient(endpoint: string, access: ScanExchange, session: AbortSignal) {
  async function request<T>(path: string, data: object, signal?: AbortSignal): Promise<T> {
    const body = JSON.stringify({ version: access.version, ...data });
    if (path === "/draft" && new TextEncoder().encode(body).byteLength > 65_536) {
      throw new Error("Save a smaller selection of reviewed controls.");
    }
    const deadline = AbortSignal.timeout(path === "/enrich" ? 20_000 : 8_000);
    const result = await fetch(endpoint + path, { method: "POST", credentials: "omit",
      headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" },
      body, signal: AbortSignal.any(signal ? [session, signal, deadline] : [session, deadline]) });
    if (!result.ok) {
      const payload = await result.json().catch(() => ({}));
      const message = result.status === 409 ? "This draft changed. Open a new scan from Knowledge before editing again."
        : result.status === 404 ? "This scan session is unavailable. Open a new scan from Knowledge."
        : result.status === 400 ? "Check that the description contains only safe product information."
        : payload.error === "geo_agent_daily_limit" ? "This site has reached its daily AI limit."
        : result.status === 429 ? "The AI request limit was reached."
        : "The request did not finish. Try again.";
      const retry = result.status === 429 && payload.error !== "geo_agent_daily_limit"
        ? Number(result.headers.get("Retry-After")) || 60 : 0;
      throw new ScanRequestError(result.status, message, retry);
    }
    return result.json();
  }

  return {
    async stage(elements: unknown[]) {
      const result = await request<{ version: number; differences?: { overflow: number; ambiguous: number };
        matches?: { index: number; element: ScanDescription }[] }>("/draft", { elements });
      access.version = result.version;
      return result;
    },
    async enrich(ids: string[], signal: AbortSignal, waiting: (seconds: number) => void, regenerate = false) {
      for (;;) {
        try {
          return await request<{ suggestions: ScanSuggestion[]; uncertain: string[]; diagnostics?: { id: string; reason: string }[]; tokens: number }>("/enrich",
            { ids, ...(regenerate && { regenerate: true }) }, signal);
        } catch (error) {
          if (!(error instanceof ScanRequestError) || !error.retryAfter ||
              Date.now() + error.retryAfter * 1000 >= Date.parse(access.expiresAt)) throw error;
          waiting(error.retryAfter);
          await new Promise<void>((resolve, reject) => {
            const abort = () => { clearTimeout(timer); reject(signal.reason); };
            const timer = window.setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, error.retryAfter * 1000);
            signal.addEventListener("abort", abort, { once: true });
            if (signal.aborted) abort();
          });
        }
      }
    },
    async save(changes: { id: string; description: string; ai?: Pick<ScanSuggestion, "semantic" | "proof"> }[]) {
      const result = await request<{ version: number; elements: ScanDescription[] }>("/descriptions", { changes });
      access.version = result.version;
      return result.elements;
    },
  };
}
