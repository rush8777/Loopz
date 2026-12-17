import type { ScreenAccess } from "./screenAccess";
import type { GeoTaskController } from "./taskController";
import type { GuidanceStatus } from "./types";
type DockIcon = "play" | "pointer" | "retry" | "confirm" | "pause" | "pointerOff" | "cancel";
type DockOptions = {
    controller: GeoTaskController;
    screen: ScreenAccess;
    prompting: boolean;
    walkthrough?: GuidanceStatus;
    cancelWalkthrough(): void;
    requestScreen(): void;
    revokeScreen(): void;
    highlighting: boolean;
};
export declare const taskDockCss = "\n.geo-dock{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;max-width:calc(100vw - 24px);width:max-content;padding:4px 6px;border-radius:22px;background:var(--bg);color:var(--ink);border:1px solid var(--border);box-shadow:0 6px 24px #11182722;pointer-events:auto;font:13px/1.35 system-ui,sans-serif;z-index:2}\n.geo-dock[hidden]{display:none}.geo-dock-mark{display:grid;place-items:center;flex:none;background:var(--brand);color:var(--on-brand);width:24px;height:24px;border-radius:50%;font-weight:700}.geo-dock-status{min-width:0;max-width:170px;overflow-wrap:anywhere;font-size:12px}.geo-dock-actions{display:flex;flex:none;gap:1px;align-items:center}.geo-dock button{display:grid;place-items:center;flex:none;width:28px;height:28px;min-height:28px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted)}.geo-dock button svg{width:16px;height:16px}.geo-dock button:hover{background:var(--surface);color:var(--ink)}.geo-dock[data-state=\"working\"] .geo-dock-mark{animation:geo-dock-pulse 1.3s ease-in-out infinite}@keyframes geo-dock-pulse{50%{opacity:.55}}@media(prefers-reduced-motion:reduce){.geo-dock-mark{animation:none!important}}@media(max-width:480px){.geo-dock{bottom:max(76px,calc(env(safe-area-inset-bottom) + 60px));gap:4px}.geo-dock-status{max-width:min(170px,42vw)}.geo-dock button{width:32px;height:32px}}\n.geo-dock{display:block}.geo-dock-row{display:flex;align-items:center;gap:6px}.geo-dock-expanded{max-width:min(330px,calc(100vw - 48px))}\n.geo-dock-expanded:not([hidden]){margin:4px 6px 7px;padding:5px 0;border-bottom:1px solid var(--border)}\n.geo-dock-expanded p{margin:0 0 6px;font-size:12px;overflow-wrap:anywhere}\n.geo-dock-expanded button{display:inline-flex;width:auto;padding:4px 9px;border:1px solid var(--border);border-radius:8px;margin:2px 4px 2px 0}\n.geo-dock-expanded .guidance{padding:0;border:0;margin:0}\n.geo-dock[data-state=\"intervention\"] .geo-dock-mark{background:var(--surface);color:var(--ink);outline:1px solid var(--border)}\n.geo-dock[data-state=\"executing\"] .geo-dock-mark,.geo-dock[data-state=\"observing\"] .geo-dock-mark{animation:geo-dock-pulse 1.3s ease-in-out infinite}\n";
export declare class GeoTaskDock {
    private icon;
    private button;
    readonly element: HTMLDivElement;
    readonly expanded: HTMLDivElement;
    private status;
    private actions;
    private prompt;
    constructor(icon: (control: HTMLButtonElement, label: string, icon: DockIcon) => void, button: (label: string) => HTMLButtonElement);
    render({ controller, screen, prompting, walkthrough, cancelWalkthrough, requestScreen, revokeScreen, highlighting }: DockOptions): void;
}
export {};
