/** Observe only during a visitor-initiated interaction. No server requests are
 * made until the authorized condition is visible or an unknown state settles. */
export declare function waitForTransition(signal: AbortSignal, check?: () => boolean, timeoutMs?: number): Promise<boolean>;
