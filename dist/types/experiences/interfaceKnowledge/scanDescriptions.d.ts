export type DescriptionProvenance = "documentation" | "interface" | "destination" | "walkthrough" | "inferred" | "observed";
export declare const suggestionStatus: (kind?: DescriptionProvenance) => "AI-inferred · review" | "Interface-based · review" | "Knowledge-informed · review" | "AI-generated";
export declare const descriptionFailure: (_reason?: string) => string;
export type ScanDescription = {
    id: string;
    label: string;
    role: string;
    container?: string;
    selectors: string[];
    description: string;
    goals?: string[];
    provenance?: DescriptionProvenance;
    needsDescription: boolean;
    manuallyEdited: boolean;
};
export type ScanSuggestion = {
    id: string;
    description: string;
    semantic: {
        goals: string[];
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
    version: number;
    expiresAt: string;
    elements?: ScanDescription[];
};
export declare class ScanRequestError extends Error {
    readonly status: number;
    readonly retryAfter: number;
    constructor(status: number, message: string, retryAfter: number);
}
export declare function scanDescriptionClient(endpoint: string, access: ScanExchange, session: AbortSignal): {
    stage(elements: unknown[]): Promise<{
        version: number;
        differences?: {
            overflow: number;
            ambiguous: number;
        };
        matches?: {
            index: number;
            element: ScanDescription;
        }[];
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
