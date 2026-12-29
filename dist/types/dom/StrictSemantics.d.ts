declare const containers: readonly ["nav", "main", "aside", "header", "footer", "form", "fieldset", "section"];
type Container = typeof containers[number];
export type StrictSemantics = {
    role: string;
    label?: string;
    container?: Container;
    disabled: boolean;
    required: boolean;
    expanded?: boolean;
};
export declare function composedParent(element: Element): Element | null;
export declare function isStrictlyExcluded(element: Element, structure?: boolean, includeHidden?: boolean): boolean;
export declare function normalizeStaticSemanticLabel(text: string | null | undefined): string | undefined;
export declare function approvedSemanticText(text: string | null | undefined, approvedLabels: ReadonlySet<string>): string | undefined;
/** Local suggestions require an explicit admin review. Visitor capture still
 * matches names against its revision allowlist before returning observations. */
export declare function suggestInterfaceLabel(element: Element): string | undefined;
export declare function readStrictSemantics(element: Element, approvedLabels: ReadonlySet<string>, structure?: boolean): StrictSemantics | null;
/** Routes must match a reviewed static path. Never serialize a dynamic segment, origin, query or fragment. */
export declare function strictSemanticRoute({ pathname }: Pick<Location, "pathname">, approvedPaths: ReadonlySet<string>): string | null;
/** Use only reviewed, static selector attributes. No attribute data is returned by readStrictSemantics. */
export declare function isStaticSemanticToken(value: string): boolean;
export declare function isApprovedSemanticAttribute(attribute: string, value: string, approvedValues: ReadonlySet<string>): boolean;
export {};
