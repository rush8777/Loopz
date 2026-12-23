import type { ScreenAccess } from "./screenAccess";
import type { GeoTaskController } from "./taskController";
import type { GuidanceStatus } from "./types";
type DockIcon = "play" | "pointer" | "retry" | "confirm" | "pause" | "pointerOff" | "cancel" | "more" | "expand";
type DockOptions = {
    controller: GeoTaskController;
    screen: ScreenAccess;
    prompting: boolean;
    walkthrough?: GuidanceStatus;
    walkthroughPrompt?: boolean;
    cancelWalkthrough(): void;
    requestScreen(): void;
    revokeScreen(): void;
    highlighting: boolean;
};
export declare const taskDockCss = "\n.geo-dock{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 24px);pointer-events:none;z-index:2;font:13px/1.35 system-ui,sans-serif;--dock-bg:#253044;--dock-ink:#f5f7fc;--dock-muted:#c7d0df}\n.geo-dock[hidden]{display:none}\n.geo-dock-row{display:flex;align-items:center;gap:7px;padding:4px 6px;min-height:42px;border:1px solid #ffffff24;border-radius:24px;background:var(--dock-bg);color:var(--dock-ink);box-shadow:0 6px 22px #172e5940;pointer-events:auto}\n.geo-dock-mark{width:32px;height:32px}.geo-dock-status{min-width:0;max-width:185px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-weight:550}\n.geo-dock-actions{display:flex;flex:none;gap:2px;align-items:center}.geo-dock-row button{display:grid;place-items:center;flex:none;width:32px;height:32px;min-height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dock-muted)}\n.geo-dock-row button svg{width:16px;height:16px}.geo-dock-row button:hover,.geo-dock-row button[aria-expanded=true]{background:#ffffff20;color:#fff}\n.geo-dock-expanded,.geo-dock-menu{position:absolute;bottom:calc(100% + 9px);left:50%;transform:translateX(-50%);width:min(310px,calc(100vw - 24px));max-height:min(340px,calc(100dvh - 100px));overflow:auto;overscroll-behavior:contain;padding:12px;border:1px solid var(--border);border-radius:18px;background:var(--bg);color:var(--ink);box-shadow:0 12px 36px #11182725;pointer-events:auto}\n.geo-dock-expanded p{margin:0 0 10px;font-size:13px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}\n.geo-dock-expanded .geo-prompt-label{font-size:11px;font-weight:650;color:var(--muted);margin-bottom:6px}\n.geo-dock-expanded button,.geo-dock-menu button{display:flex;align-items:center;justify-content:space-between;width:100%;height:auto;min-height:38px;text-align:start;font-size:12px;line-height:1.35;padding:9px 11px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--ink);margin:0;white-space:normal;overflow-wrap:anywhere}\n.geo-dock-expanded button+button,.geo-dock-menu button+button{margin-top:6px}.geo-dock-expanded button:hover,.geo-dock-menu button:hover{border-color:var(--brand)}\n.geo-dock-expanded button.geo-primary{background:var(--brand);color:var(--on-brand);border-color:transparent;font-weight:600}\n.geo-dock-expanded .guidance{padding:0;border:0;margin:0}.geo-dock-expanded .guidance button{margin:6px 0 0}.geo-dock-expanded .guidance p{margin-bottom:8px}\n.geo-dock-menu{width:min(220px,calc(100vw - 24px));padding:6px}\n.geo-dock-menu button{border:none;background:transparent}.geo-dock-menu button:hover{background:var(--surface)}\n.geo-dock[data-state=\"completed\"] .geo-dock-status{color:#a3edc2}\n@media(max-width:480px){.geo-dock{bottom:max(16px,env(safe-area-inset-bottom))}.geo-dock-row{gap:4px}.geo-dock-status{max-width:min(145px,35vw)}.geo-dock-row button{width:34px;height:34px;min-height:34px}.geo-dock-expanded,.geo-dock-menu{max-height:calc(100dvh - 90px)}}\n";
export declare class GeoTaskDock {
    private icon;
    private button;
    readonly element: HTMLDivElement;
    readonly expanded: HTMLDivElement;
    private status;
    private actions;
    private prompt;
    private mark;
    private menu;
    private menuToggle;
    private promptToggle;
    private promptDismissed;
    private panelKey;
    private currentWorking;
    private controlsKey;
    constructor(icon: (control: HTMLButtonElement, label: string, icon: DockIcon) => void, button: (label: string) => HTMLButtonElement);
    refreshMark(): void;
    private setMenuOpen;
    private syncPrompt;
    render({ controller, screen, prompting, walkthrough, walkthroughPrompt, cancelWalkthrough, requestScreen, revokeScreen, highlighting }: DockOptions): void;
}
export {};
