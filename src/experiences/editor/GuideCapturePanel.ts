import { dockIcon, dockPopup, dockTrigger, geoDockMark } from "./EditorDock";

export { dockPanelStyles as captureStyles } from "./EditorDockPanelStyles";

export const captureControls = (skill: boolean) => `
  ${skill ? "" : `<div class="dock-group">${dockTrigger("generate", "Plan a guide with Geo", geoDockMark + '<span>Geo</span>', 'data-capture-geo')}</div>`}
  <div class="dock-group dock-modes" data-capture-modes role="group" aria-label="Capture mode">
    <button type="button" data-mode="select" title="Select elements ? Shift + F8">${dockIcon("select")} Select</button>
    <button type="button" data-mode="navigate" title="Navigate ? Shift + F8">${dockIcon("navigate")} Navigate</button>
  </div>
  <div class="dock-group" data-capture-actions>
    ${dockTrigger("targets", "Captured elements", '<span class="dock-chip" data-capture-count>0 elements</span>')}
    <button type="button" data-undo-target aria-label="Undo last selection" title="Undo last selection">${dockIcon("undo")}</button>
    ${skill ? "" : dockTrigger("generate", "Generate guide", dockIcon("spark") + " Generate", 'data-generate data-primary')}
  </div>
  ${skill ? "" : `<div class="dock-group" data-capture-review hidden>
    <span class="dock-indicator" data-capture-stage></span>
    <button type="button" data-previous aria-label="Previous step" title="Previous step" hidden>${dockIcon("left")}</button>
    <span class="dock-chip" data-preview-position hidden></span>
    <button type="button" data-next aria-label="Next step" title="Next step" hidden>${dockIcon("right")}</button>
    ${dockTrigger("generate", "Review guide generation", 'Review')}
  </div>`}
  <div class="dock-group">
    ${dockTrigger("capture-status", "Capture status", '<span class="dock-status-text" data-checkpoint>Restoring?</span>', 'data-capture-status')}
    <button type="button" data-pause hidden>Pause</button>
    <button type="button" data-finish-capture hidden>Finish recording</button>
    <button type="button" data-close aria-label="Close Guided Capture" title="Close Guided Capture">${dockIcon("close")}</button>
  </div>`;

export const capturePopups = (skill: boolean) =>
  dockPopup("targets", "Captured elements", `<div class="dock-pop-body">
    <p class="muted" data-instructions role="status"></p>
    <ol data-targets aria-label="Captured elements"></ol>
    <div class="row"><button type="button" data-restart>Restart capture</button><button type="button" data-discard>Discard and close</button></div>
    <small>Shift + F8 switches modes. Shift + Tab also works in menus and listboxes.</small>
  </div>`) +
  (skill ? "" : dockPopup("generate", "Generate a guide", `<div class="dock-pop-body">
    <section data-capture hidden>
      <form data-prompt-form>
        <label>What should this guide help users do?
          <textarea data-prompt rows="3" maxlength="2000" required placeholder="Help new customers create their first invoice."></textarea>
        </label>
        <div class="row"><button type="submit" data-primary data-plan>Plan with Geo</button></div>
      </form>
    </section>
    <section data-plan-panel hidden>
      <h2>Review the plan</h2>
      <div data-plan-steps></div>
      <div class="row"><button type="button" data-compile data-primary>Generate preview</button><button type="button" data-edit-capture>Back to capture</button></div>
    </section>
    <section data-preview hidden>
      <h2>Design preview</h2>
      <p class="muted">Inspect layouts here. Apply the draft to test the full journey in the editor.</p>
      <p data-preview-details class="muted"></p>
      <p data-preview-target class="muted" role="status"></p>
      <div class="row"><button type="button" data-apply data-primary>Apply to draft</button><button type="button" data-edit-plan>Edit plan</button></div>
    </section>
    <p class="muted" data-workflow-message role="status" aria-live="polite" hidden></p>
    <div class="row"><button type="button" data-cancel hidden>Stop</button></div>
  </div>`, geoDockMark)) +
  dockPopup("capture-status", "Capture status", `<div class="dock-pop-body">
    <p class="muted" data-message role="status" aria-live="polite">Restoring capture?</p>
    <p class="muted" data-checkpoint-details role="status"></p>
    <div class="row">
      <button type="button" data-retry hidden>Retry checkpoint</button>
      <button type="button" data-refresh hidden>Load latest checkpoint</button>
      <button type="button" data-reload hidden>Retry loading capture</button>
    </div>
  </div>`);

export function captureHtml(text: string): string {
  return text.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}
