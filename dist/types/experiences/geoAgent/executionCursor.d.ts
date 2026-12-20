export declare class ExecutionCursor {
    private readonly signal;
    private readonly host;
    private readonly reduced;
    private timer;
    private frame;
    private settle?;
    private disposed;
    constructor(signal: AbortSignal);
    private position;
    move(target: HTMLElement, current: () => boolean): Promise<boolean>;
    dispatch(target: HTMLElement, navigating?: boolean): void;
    verified(target: HTMLElement): Promise<void>;
    dispose: () => void;
}
