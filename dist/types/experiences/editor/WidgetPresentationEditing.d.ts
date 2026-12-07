import type { OnsiteCell } from "../onsite/OnsiteDocument";
export declare function copyPresentationIds(source: OnsiteCell, copy: OnsiteCell, ids?: Map<string, string>): Map<string, string>;
export declare function reconcileWidgetSelectors(css: string, root: OnsiteCell, copies: ReadonlyMap<string, string>): string;
export declare function presentationProperties(css: string, ...elements: Array<HTMLElement | null | undefined>): string[];
/** Release just an explicit, local, ID-scoped declaration. Shared rules and shorthands stay intact. */
export declare function releaseWidgetProperty(css: string, id: string, property: string): string | undefined;
