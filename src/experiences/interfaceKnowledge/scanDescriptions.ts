export type DescriptionProvenance = "documentation" | "interface" | "destination" | "walkthrough" | "inferred" | "observed";

export const suggestionStatus = (kind?: DescriptionProvenance) =>
  kind === "inferred" ? "AI-inferred · review" : kind === "observed" ? "Interface-based · review" :
  kind ? "Knowledge-informed · review" : "AI-generated";

export const descriptionFailure = (_reason?: string) => "No new suggestion was received. Your current description is still editable.";

export type ScanDescription = {
  suggestedRisk?: "low" | "moderate" | "high" | "critical" | "unknown";
  id: string;
  label: string;
  role: string;
  container?: string;
  destination?: string;
  parentLabel?: string;
  selectors: string[];
  description: string;
  goals?: string[];
  provenance?: DescriptionProvenance;
  needsDescription: boolean;
  manuallyEdited: boolean;
  readable?: boolean;
};

export type ScanSuggestion = {
  id: string;
  description: string;
  semantic: { goals: string[]; suggestedRisk?: ScanDescription["suggestedRisk"]; evidence?: { kind: DescriptionProvenance; id: string } };
  proof: string;
};

export type ScanExchange = {
  token: string;
  route: string;
  destinationRoutes?: string[];
  continuous?: boolean;
  patterns?: string[];
  pageId?: string;
  version: number;
  expiresAt: string;
  elements?: ScanDescription[];
  autoApprove?: boolean;
};

export class ScanRequestError extends Error {
  constructor(readonly status: number, message: string, readonly retryAfter: number) { super(message); }
}

export function scanDescriptionClient(endpoint: string, access: ScanExchange, session: AbortSignal) {
  const key = access.pageId && "movcues:pending:" + access.pageId;
  let pending: string | undefined;
  if (key) {
    try {
      const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (value?.version === access.version && value.expiresAt === access.expiresAt) pending = value.proof;
    } catch { /* A missing proof leaves controls in review. */ }
  }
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
        : payload.error === "invalid_interface_pending" ? "This scan?s draft approval expired. Reopen the scanner from Knowledge."
        : payload.error === "invalid_interface_suggestion" ? "The suggestion could not be verified. Generate it again."
        : payload.error === "interface_destination" ? "A linked page changed. Rescan to refresh its destination."
        : result.status === 400 && path === "/descriptions" ? "Check that the description contains only safe product information."
        : result.status === 400 ? "The scanner could not verify the selected controls. Rescan and try again."
        : payload.error === "geo_agent_daily_limit" ? "This site has reached its daily AI limit."
        : result.status === 429 ? "The AI request limit was reached."
        : "The request did not finish. Try again.";
      const retry = result.status === 429 && payload.error !== "geo_agent_daily_limit"
        ? Number(result.headers.get("Retry-After")) || 60 : 0;
      throw new ScanRequestError(result.status, message, retry);
    }
    return result.json();
  }

  function rememberPending(proof?: string) {
    pending = proof;
    if (key) {
      try { sessionStorage.setItem(key, JSON.stringify({ version: access.version, expiresAt: access.expiresAt, proof })); } catch { /* Optional recovery. */ }
    }
  }
  return {
    async savePreview(image: string) {
      await request("/preview", { image: image.split(",")[1] });
    },
    async stage(elements: unknown[], publish = false, complete = false) {
      const result = await request<{ version: number; automatic?: boolean; differences?: { overflow: number; ambiguous: number };
        matches?: { index: number; element: ScanDescription }[]; pending?: string }>("/draft", { elements, pending, ...(publish && { publish, complete }) });
      access.version = result.version;
      rememberPending(result.pending);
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
      const result = await request<{ version: number; elements: ScanDescription[]; pending?: string }>("/descriptions", { changes, pending });
      access.version = result.version;
      rememberPending(result.pending);
      return result.elements;
    },
  };
}
