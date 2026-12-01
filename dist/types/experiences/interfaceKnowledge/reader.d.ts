import type { InterfaceReader } from "./types";
export declare function matchesScreenPage(pattern: string, pathname: string): boolean;
export declare function interfaceNodes(root?: ParentNode): Generator<Element>;
export declare function isInterfaceCandidate(element: Element): boolean;
export declare function walkInterface(visit: (node: Element) => void, signal: AbortSignal, root?: ParentNode, start?: number): boolean;
export declare const reader: InterfaceReader;
