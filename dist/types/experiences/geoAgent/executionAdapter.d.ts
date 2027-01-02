import type { InterfaceReader, HighlightTarget, LiveControl } from "../interfaceKnowledge/types";
export type ClaimedOperation = {
    id: string;
    expiresAt: number;
    highlightActionId: string;
    action: "click" | "type" | "select" | "navigate" | "clear";
    live?: true;
    completion: "expanded" | "visible" | "local_value" | "route";
    target: HighlightTarget & Partial<LiveControl>;
    expected: HighlightTarget;
    value?: string;
    valueKind?: "checkbox_state";
};
export declare function executeOperation(operation: ClaimedOperation, reader: InterfaceReader, signal: AbortSignal, canDispatch: () => boolean): Promise<"unknown" | "navigating" | "local" | "observed">;
export type ExecutionAdapter = typeof executeOperation;
