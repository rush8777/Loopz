export declare function scanHighlight(outline: HTMLElement, caption: HTMLElement): {
    hide(): void;
    show(initial: Element, label: string, resolve: (target: Element) => Element | null, scroll: boolean): void;
};
