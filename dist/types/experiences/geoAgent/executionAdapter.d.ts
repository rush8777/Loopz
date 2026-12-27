import type { InterfaceReader, HighlightTarget } from "../interfaceKnowledge/types";
export type ClaimedOperation = {
    id: string;
    expiresAt: number;
    highlightActionId: string;
    action: "click" | "type" | "select" | "navigate";
    completion: "expanded" | "visible" | "local_value" | "route";
    target: HighlightTarget;
    expected: HighlightTarget;
    value?: string;
    valueKind?: "checkbox_state";
};
export declare function executeOperation(operation: ClaimedOperation, reader: InterfaceReader, signal: AbortSignal, canDispatch: () => boolean): Promise<"unknown" | "navigating" | "local" | "observed">;
export type ExecutionAdapter = typeof executeOperation;
