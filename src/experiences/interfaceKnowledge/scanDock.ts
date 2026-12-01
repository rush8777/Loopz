import { dockIcon, dockPopup, dockTrigger, geoDockMark } from "../editor/EditorDock";

export const scanControls = `
  <div class="dock-group">
    <span class="dock-indicator dock-brand">${geoDockMark}<span class="dock-wide-label">Interface Scan</span></span>
  </div>
  <div class="dock-group dock-modes" role="group" aria-label="Interface scan controls">
    <button type="button" data-scan aria-label="Scan" title="Scan this page">${dockIcon("layers")} Scan</button>
    <button type="button" data-interact aria-pressed="false" aria-label="Interact" title="Interact with the page">${dockIcon("navigate")}<span class="dock-wide-label">Interact</span></button>
    <button type="button" data-pick aria-pressed="false" aria-label="Select element" title="Select an element">${dockIcon("select")}</button>
  </div>
  <div class="dock-group">
    ${dockTrigger("review", "Review", dockIcon("target") + '<span class="dock-wide-label">Review</span><span class="dock-chip" data-count>0</span>')}
    <button type="button" data-finish data-primary title="Finish and save draft">${dockIcon("check")} Finish</button>
  </div>
  <div class="dock-group">
    ${dockTrigger("status", "Scan status", '<span class="dock-status-text" data-status role="status" aria-live="polite">Ready</span>')}
    <button type="button" data-cancel aria-label="Close Interface Scan" title="Close Interface Scan">${dockIcon("close")}</button>
  </div>`;

export const scanPopups =
  dockPopup("review", "Review interface elements", `<div class="dock-pop-body">
    <p class="muted">Review names and descriptions. Include only product controls whose labels are safe to share.</p>
    <p class="muted" data-discovery-summary></p>
    <div class="row"><button type="button" data-review-all>Include all named controls</button><button type="button" data-clear-review>Clear selection</button></div>
    <ol data-list aria-label="Scanned interface elements"></ol>
    <p class="muted" data-scan-message hidden></p>
    <div class="row"><button type="button" data-save data-primary>Save draft</button></div>
  </div>`, geoDockMark) +
  dockPopup("status", "Scan status", `<div class="dock-pop-body">
    <p class="muted" data-scan-message>Scan the page or select an element to get started.</p>
  </div>`);
