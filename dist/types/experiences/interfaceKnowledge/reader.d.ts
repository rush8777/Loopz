import type { InterfaceReader } from "./types";
export declare function matchesScreenPage(pattern: string, pathname: string): boolean;
export declare function walkInterface(visit: (node: Element) => void, signal: AbortSignal, root?: ParentNode): boolean;
export declare const reader: InterfaceReader;
