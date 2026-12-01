export declare const MAX_CANDIDATES = 160;
export declare function safeTargets(element: Element): string[];
export declare function navigationTarget(element: Element): string | undefined;
export declare function semanticParent(element: Element, candidates: ReadonlySet<Element>): Element | undefined;
export declare function describeControl(role: string, label: string): string;
