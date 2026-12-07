import type { ExperienceBehavior, ExperienceContent, ExperienceDesign, WidgetBuilderState } from "../types";
import { type RenderCallbacks } from "./AnchoredCardRenderer";
export type CursorFollowerDesign = {
    design: ExperienceDesign;
    builder?: WidgetBuilderState;
    cursorOffset?: ExperienceBehavior["cursorOffset"];
};
export type MountGuidanceFollower = (root: ShadowRoot, design: CursorFollowerDesign | undefined, input: {
    label: string;
    instruction: string;
    target: DOMRectReadOnly;
    trackPointer: boolean;
}) => {
    setTarget: (target: DOMRectReadOnly) => void;
    setTracking: (tracking: boolean) => void;
    destroy: () => void;
};
export declare class CursorFollowRenderer {
    private cleanup?;
    private updateTarget?;
    private updateTracking?;
    render(root: ShadowRoot, content: ExperienceContent, design: ExperienceDesign, behavior: ExperienceBehavior, callbacks: RenderCallbacks, builder?: WidgetBuilderState, guidance?: {
        target: DOMRectReadOnly;
        trackPointer: boolean;
    }): HTMLElement;
    setTarget(target: DOMRectReadOnly): void;
    setTracking(tracking: boolean): void;
    destroy(): void;
}
