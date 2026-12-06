import type { ChecklistItem } from "../types";
import type { ChecklistView, OnsiteChecklistContext } from "../checklist/ChecklistMarkup";
import type { ExperienceContent, SurveyConfig, SurveyStep, SurveyQuestion, WidgetBuilderState, WidgetType } from "../types";
import { type OnsiteBlock, type OnsiteCell, type OnsiteDocument, type OnsiteSizing } from "../onsite/OnsiteDocument";
import { type EditorAiProposal } from "./AiEditing";
export type CompositionSelection = {
    kind: "step";
    label: string;
} | {
    kind: "cell";
    label: string;
    cellId: string;
} | {
    kind: "block";
    label: string;
    cellId: string;
    blockId: string;
    blockType: OnsiteBlock["type"];
};
interface Callbacks {
    onUndo?(): void;
    onRedo?(): void;
    canUndo?(): boolean;
    canRedo?(): boolean;
    onTransaction?(): void;
    onChange(typing?: boolean): void;
    onSelectionChange(selection: CompositionSelection): void;
    onValidation(errors: string[]): void;
    onImageStatus?(message: string): void;
    onPatch?(): void;
}
type CellEdge = "top" | "right" | "bottom" | "left";
/** Structured on-site authoring. It is imported only by the lazy editor bundle. */
export declare class OnsiteCompositionEditor {
    private root;
    private builder;
    private content;
    private widgetType;
    private guide;
    private callbacks;
    private survey?;
    private checklist?;
    private themeCss;
    private document;
    private source;
    private previewRootStyle;
    private surface;
    private toolbar;
    private palette;
    private edgeButtons;
    private insertion;
    private paletteAnchor;
    private toolFrame;
    private handles;
    private selection;
    private history;
    private historyIndex;
    private historyBytes;
    private compileTimer;
    private typingTimer;
    private composing;
    private resizeCleanup;
    private resizeFrame;
    private destroyed;
    private compiledState;
    private readonly migrated;
    private imageInput;
    private imageFileTarget;
    private imageRequest;
    private imagePlaceholders;
    private imageDropTarget;
    private savedRange;
    private moveSource;
    private checklistView;
    constructor(root: ShadowRoot, builder: WidgetBuilderState, content: ExperienceContent, widgetType: WidgetType | "anchored_card" | "modal" | "checklist", guide: boolean, callbacks: Callbacks, survey?: {
        config: SurveyConfig;
        step: SurveyStep;
    } | undefined, checklist?: OnsiteChecklistContext | undefined, themeCss?: string);
    start(): void;
    restoreBuilder(builder: WidgetBuilderState, content: ExperienceContent): void;
    isSource(): boolean;
    getDocument(): OnsiteDocument;
    getSelection(): CompositionSelection;
    getSelectedCell(): OnsiteCell | null;
    getSelectedBlock(): OnsiteBlock | null;
    canUndo(): boolean;
    canRedo(): boolean;
    isComposing(): boolean;
    getValidation(): string[];
    /** Commits an already-reviewed AI proposal as one undoable transaction. */
    applyAiProposal(proposal: EditorAiProposal): boolean;
    flush(): boolean;
    snapshot(): {
        builder: WidgetBuilderState;
        content: ExperienceContent;
    };
    undo(): void;
    redo(): void;
    restoreSelection(selection: CompositionSelection): void;
    selectStep(): void;
    selectParent(): void;
    selectChild(): void;
    insertBlock(type: OnsiteBlock["type"], insertion?: {
        cellId: string;
        edge: CellEdge;
    }): boolean;
    split(direction: "row" | "column"): boolean;
    addEdge(edge: "top" | "right" | "bottom" | "left"): void;
    duplicate(): boolean;
    remove(): boolean;
    move(delta: -1 | 1): boolean;
    /** Move the existing subtree; never regenerate its cell/block/action IDs. */
    moveTo(targetId: string, before?: boolean, sourceId?: string | undefined): boolean;
    private checklistState;
    updateChecklistViewWidth(width: number): void;
    refreshChecklist(): void;
    setChecklistView(view: ChecklistView): void;
    getSelectedTask(): ChecklistItem | null;
    updateChecklist(update: (next: OnsiteChecklistContext) => void): boolean;
    insertTask(insertion?: {
        cellId: string;
        edge: CellEdge;
    }): boolean;
    private surveyContext;
    private historyState;
    getSelectedQuestion(): SurveyQuestion | null;
    refreshSurvey(): void;
    insertQuestion(type: SurveyQuestion["type"], insertion?: {
        cellId: string;
        edge: CellEdge;
    }): boolean;
    updateStepHeading(label: string): boolean;
    updateBranching(branching: NonNullable<SurveyStep["branching"]>): boolean;
    updateQuestion(question: SurveyQuestion): boolean;
    updateCell(update: Partial<Pick<OnsiteCell, "direction" | "align" | "justify" | "gap" | "padding" | "style" | "responsiveStack">> & {
        sizing?: OnsiteSizing;
    }): void;
    updateBlock(update: Partial<OnsiteBlock>): void;
    chooseImageFile(blockId?: string): void;
    setImageSource(src: string): boolean;
    setImageFile(file: File, blockId?: string): Promise<boolean>;
    updateButtonAction(action: {
        type: "next_step" | "previous_step" | "dismiss";
    } | {
        type: "open_url";
        url: string;
    } | {
        type: "track_event";
        eventName: string;
    }): void;
    editSelected(): void;
    setAlignment(align: "left" | "center" | "right"): void;
    formatInline(tag: "strong" | "em" | "u"): boolean;
    toggleList(tag: "ul" | "ol"): boolean;
    applyLink(url: string): boolean;
    private wrapSelection;
    rememberSelection: () => void;
    private select;
    private beforeTransaction;
    private commit;
    private compileAndPatch;
    private scheduleCompile;
    private compile;
    private repairDocumentStructure;
    private pushHistory;
    private restore;
    private onSurfaceClick;
    private onImageDragOver;
    private onImageDragLeave;
    private clearImageDrop;
    private dropBefore;
    private onMoveDragStart;
    private cancelMove;
    private onImageDrop;
    private onDoubleClick;
    private onInput;
    private onBlur;
    private onCompositionStart;
    private onCompositionEnd;
    private onSurfaceKeyDown;
    private onPaste;
    private moveDestinations;
    private onToolbarClick;
    private onPaletteClick;
    private openPalette;
    private closePalette;
    private dismissPalette;
    private onPaletteKeyDown;
    private syncToolbarState;
    private positionTools;
    private updateToolPositions;
    private availableCanvasBounds;
    private renderResizeHandles;
    private positionHandles;
    private startResize;
    private resizeWithKeyboard;
    destroy(): void;
}
export {};
