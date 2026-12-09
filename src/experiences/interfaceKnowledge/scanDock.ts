import { dockIcon, geoDockMark } from "../editor/EditorDock";

export const scanControls = `
  <div class="dock-group">
    <span class="dock-indicator dock-brand">${geoDockMark}<span class="dock-wide-label">Interface Scan</span></span>
  </div>
  <div class="dock-group dock-modes" role="group" aria-label="Interface scan controls">
    <button type="button" data-scan aria-label="Scan" title="Scan this page">${dockIcon("layers")} Scan</button>
    <button type="button" data-interact aria-pressed="false" aria-label="Interact" title="Interact with the page">${dockIcon("navigate")}<span class="dock-wide-label">Interact</span></button>
  </div>
  <div class="dock-group">
    <button type="button" data-finish data-primary title="Finish and save draft">${dockIcon("check")} Finish</button>
  </div>
  <div class="dock-group">
    <button type="button" data-cancel aria-label="Close Interface Scan" title="Close Interface Scan">${dockIcon("close")}</button>
  </div>`;

export const scanReview = `
  <section class="dock-popup scan-review" aria-label="Review interface elements">
    <div class="dock-popup-heading">
      <strong>${geoDockMark} Scanned elements <span data-count>0</span></strong>
      <button type="button" data-move-panel aria-label="Move review panel" title="Drag or use arrow keys to move">⠿</button>
    </div>
    <div class="dock-pop-body">
    <label>Search elements<input type="search" data-search></label>
    <div class="row"><button type="button" data-generate data-primary>Generate AI descriptions</button><button type="button" data-cancel-generation hidden>Cancel generation</button></div>
    <p class="muted" data-generation-progress role="status" hidden></p>
    <div class="row"><button type="button" data-review-all>Include all named controls</button><button type="button" data-clear-review>Clear selection</button></div>
    <ol data-list aria-label="Scanned interface elements"></ol>
    <p class="muted" role="status"><strong data-status>Ready</strong> <span data-scan-message>Scan to find controls.</span></p>
    <button type="button" data-save>Save draft</button>
    </div>
  </section>`;

export const scanDescriptionPanel = `
  <svg class="scan-marks" aria-hidden="true"><path data-scan-marks fill="none" stroke="#7898f2" stroke-opacity=".65"/></svg>
  <div class="scan-outline" data-scan-outline hidden><span aria-hidden="true"></span></div>
  <dialog class="dock-popup scan-description" aria-labelledby="scan-description-title" aria-describedby="scan-description-state">
    <div class="dock-popup-heading">
      <strong id="scan-description-title" data-description-title></strong>
    </div>
    <div class="dock-pop-body">
      <p class="muted" id="scan-description-state" data-description-state></p>
      <label>Description<textarea data-description-text rows="4" maxlength="360" autofocus></textarea></label>
      <section data-description-goals hidden>
        <small>Suggested search phrases</small>
        <ul></ul>
      </section>
      <p class="muted" data-description-message role="status" hidden></p>
      <div class="row scan-description-actions">
        <button type="button" data-regenerate>Regenerate</button>
        <button type="button" data-close-description>Cancel</button>
        <button type="button" data-save-description data-primary>Save changes</button>
      </div>
    </div>
  </dialog>`;

export const scanDescriptionStyles = `
  .dock-popup.scan-review{position:fixed;inset:8px 8px auto auto;width:min(320px,calc(100vw - 16px));height:min(530px,calc(100dvh - 72px));max-height:none;transform:none;opacity:1;visibility:visible;pointer-events:auto;transition:none;--dock-line:#e3eaf5}
  .scan-review .dock-pop-body{display:flex;flex-direction:column;gap:8px;flex:1}
  .scan-review [data-move-panel]{cursor:grab;touch-action:none;font-size:18px;color:#526480}
  .scan-review [data-move-panel]:active{cursor:grabbing}
  .scan-review ol{overflow:auto;min-height:min(72px,20dvh);flex:1;align-content:start}
  .scan-review li:has([aria-current=true]){border-color:#7898f2}
  .scan-marks{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
  .scan-outline{position:fixed;pointer-events:none;z-index:1;outline:2px solid #7898f2;outline-offset:2px;border-radius:5px}
  .scan-outline span{position:absolute;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(280px,90vw);padding:3px 7px;border-radius:4px;background:#262b3c;color:#fff;font:500 11px/16px system-ui}
  .dock-popup.scan-description{position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 28px));max-height:calc(100% - 28px);transform:none;opacity:1;visibility:visible;overflow:auto;pointer-events:auto}
  .scan-description::backdrop{background:#10182830}
  .scan-description:not([open]){display:none}
  .dock-popup.scan-description .dock-pop-body{display:grid;gap:10px}
  .scan-description textarea{resize:vertical}
  .scan-description ul{margin:4px 0 0;padding-inline-start:20px}
  .scan-description li{margin:0}
  .scan-description-actions{flex-wrap:wrap;justify-content:flex-end}
  .scan-description-actions [data-regenerate]{margin-inline-end:auto}
  .scan-description-actions [data-primary],[data-generate][data-primary]{background:#262b3c;color:white;border-color:transparent}
  .scan-description [hidden],.scan-outline[hidden],[data-cancel-generation][hidden]{display:none}
  [data-edit-description]{text-align:start}
`;
