export declare function scanHighlight(outline: HTMLElement, marks: SVGPathElement, targets: () => Iterable<Element>, signal: AbortSignal, risk: (target: Element) => string | undefined): {
    update: () => void;
    show(target?: Element, label?: string, scroll?: boolean, resolve?: () => Element | undefined): void;
};
