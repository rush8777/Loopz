import type { ThemePresentation } from "../../themes/types";
import type { WidgetBuilderState } from "../types";
import type { RenderCallbacks } from "./AnchoredCardRenderer";
import { type OrdinaryButtonAction as BuilderAction, type OrdinaryButtonContext } from "../OrdinaryButtonAction";
export type { OrdinaryButtonAction as BuilderAction } from "../OrdinaryButtonAction";
export type BuilderRenderCallbacks = RenderCallbacks & {
    onActionId?: (action: BuilderAction, label: string) => void;
};
export declare function mountBuilderContent(root: ShadowRoot, card: HTMLElement, builder: WidgetBuilderState, callbacks: BuilderRenderCallbacks, allowSurveyInputs?: boolean, actionContext?: OrdinaryButtonContext, presentation?: ThemePresentation): boolean;
export declare function getBuilderWidgetPresentation(builder?: WidgetBuilderState): ThemePresentation | undefined;
export declare function resolveBuilderPresentation(builder: WidgetBuilderState, surface: HTMLElement | undefined, presentation: ThemePresentation | undefined, actionContext?: OrdinaryButtonContext): {
    mode: "none" | "css" | "layout" | "incompatible";
    css: string;
    reason?: "stylesheet" | "authored" | "layout" | "content";
};
export declare function builderPreviewCss(css: string, themeCss?: string, authoredSource?: boolean): string;
export declare function sanitizeBuilderHtml(input: string, allowSurveyInputs?: boolean): ChildNode[] | null;
export declare function safeBuilderCss(input: string): string | null;
