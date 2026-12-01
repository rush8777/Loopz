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
export declare function isStrictlyExcluded(element: Element): boolean;
export declare function approvedSemanticText(text: string | null | undefined, approvedLabels: ReadonlySet<string>): string | undefined;
export declare function readStrictSemantics(element: Element, approvedLabels: ReadonlySet<string>): StrictSemantics | null;
/** Routes must match a reviewed static path. Never serialize a dynamic segment, origin, query or fragment. */
export declare function strictSemanticRoute({ pathname }: Pick<Location, "pathname">, approvedPaths: ReadonlySet<string>): string | null;
/** Use only reviewed, static selector attributes. No attribute data is returned by readStrictSemantics. */
export declare function isApprovedSemanticAttribute(attribute: string, value: string, approvedValues: ReadonlySet<string>): boolean;
export {};
