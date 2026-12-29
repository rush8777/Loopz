export declare const MAX_CANDIDATES = 160;
export declare const trustedSelector: RegExp;
export declare function safeTargets(element: Element, destination?: string): string[];
export declare function navigationTarget(element: Element, registered?: ReadonlySet<string>): string | undefined;
export declare function semanticParent(element: Element, candidates: ReadonlySet<Element>): Element | undefined;
export declare function describeControl(role: string, label: string): string;
