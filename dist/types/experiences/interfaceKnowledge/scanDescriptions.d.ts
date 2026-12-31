export type DescriptionProvenance = "documentation" | "interface" | "destination" | "walkthrough" | "inferred" | "observed";
export declare const suggestionStatus: (kind?: DescriptionProvenance) => "AI-inferred · review" | "Interface-based · review" | "Knowledge-informed · review" | "AI-generated";
export declare const descriptionFailure: (_reason?: string) => string;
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
    semantic: {
        goals: string[];
        suggestedRisk?: ScanDescription["suggestedRisk"];
        evidence?: {
            kind: DescriptionProvenance;
            id: string;
        };
    };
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
export declare class ScanRequestError extends Error {
    readonly status: number;
    readonly retryAfter: number;
    constructor(status: number, message: string, retryAfter: number);
}
export declare function scanDescriptionClient(endpoint: string, access: ScanExchange, session: AbortSignal): {
    savePreview(image: string): Promise<void>;
    stage(elements: unknown[], publish?: boolean, complete?: boolean): Promise<{
        version: number;
        automatic?: boolean;
        differences?: {
            overflow: number;
            ambiguous: number;
        };
        matches?: {
            index: number;
            element: ScanDescription;
        }[];
        pending?: string;
    }>;
    enrich(ids: string[], signal: AbortSignal, waiting: (seconds: number) => void, regenerate?: boolean): Promise<{
        suggestions: ScanSuggestion[];
        uncertain: string[];
        diagnostics?: {
            id: string;
            reason: string;
        }[];
        tokens: number;
    }>;
    save(changes: {
        id: string;
        description: string;
        ai?: Pick<ScanSuggestion, "semantic" | "proof">;
    }[]): Promise<ScanDescription[]>;
};
