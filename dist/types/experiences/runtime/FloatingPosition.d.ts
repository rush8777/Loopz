export declare function positionFrame(render: () => void): {
    request(): void;
    cancel(): void;
};
export declare class FloatingPosition {
    private card;
    width: number;
    height: number;
    private observer?;
    private transform;
    constructor(card: HTMLElement, onResize: () => void);
    measure(): void;
    move(x: number, y: number): void;
    destroy(): void;
}
export declare const clampPosition: (value: number, min: number, max: number) => number;
