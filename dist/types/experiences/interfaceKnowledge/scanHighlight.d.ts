export declare function scanHighlight(outline: HTMLElement, marks: SVGPathElement, targets: () => Iterable<Element>, signal: AbortSignal): {
    update: () => void;
    show(target?: Element, label?: string, scroll?: boolean, resolve?: () => Element | undefined): void;
};
