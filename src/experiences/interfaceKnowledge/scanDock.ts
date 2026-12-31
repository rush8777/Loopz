import { dockIcon, geoDockMark } from "../editor/EditorDock";

export const scanControls = `
  <div class="dock-group">
    <span class="dock-indicator dock-brand">${geoDockMark}<span class="dock-wide-label">Interface Scan</span></span>
  </div>
  <div class="dock-group dock-modes" role="group" aria-label="Interface scan controls">
    <span data-learning hidden role="status"></span>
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
      <strong>${geoDockMark} Scanned elements <span class="scan-count" data-count>0</span></strong>
      <button type="button" data-move-panel aria-label="Move review panel" title="Drag or use arrow keys to move">⠿</button>
    </div>
    <div class="dock-pop-body">
      <div class="scan-toolbar">
        <label class="scan-search">
          <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="5"/><path d="m12 12 4 4"/></svg>
          <input type="search" aria-label="Search elements" placeholder="Search elements" data-search>
        </label>
        <div class="scan-generate"><button type="button" data-generate>${dockIcon("spark")} Generate AI descriptions</button><button type="button" data-cancel-generation hidden>Cancel generation</button></div>
        <p class="muted scan-progress" data-generation-progress role="status" hidden></p>
        <div class="scan-risk" data-risk-legend hidden>Suggested risk
          <span data-risk="low">Low</span><span data-risk="moderate">Moderate</span>
          <span data-risk="high">High</span><span data-risk="critical">Critical</span><span data-risk="unknown">Unknown</span>
        </div>
      </div>
      <div class="scan-selection">
        <button type="button" data-review-all aria-label="Include all named controls">Select all</button>
        <button type="button" data-clear-review>Clear selection</button>
      </div>
      <div class="scan-empty" data-empty>${dockIcon("layers")}<span>No elements scanned</span></div>
      <ol data-list aria-label="Scanned interface elements"></ol>
      <div class="scan-footer">
        <p class="muted" role="status"><strong data-status>Ready</strong> <span data-scan-message>Scan to find controls.</span></p>
        <button type="button" data-save>Save draft</button>
      </div>
    </div>
  </section>`;

export const scanDescriptionPanel = `
  <svg class="scan-marks" aria-hidden="true" fill="none"><path data-scan-marks stroke="#7898f2" stroke-opacity=".65"/>
    <path data-risk="low"/><path data-risk="moderate"/><path data-risk="high"/><path data-risk="critical"/><path data-risk="unknown"/>
  </svg>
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
  .dock-popup.scan-review{position:fixed;inset:8px 8px auto auto;width:min(320px,calc(100vw - 16px));height:auto;max-height:min(530px,calc(100dvh - 72px));transform:none;opacity:1;visibility:visible;pointer-events:auto;transition:none;--dock-line:#e3eaf5;gap:0}
  .scan-review .dock-popup-heading{min-height:46px;padding:8px 10px 8px 13px}
  .scan-review .dock-popup-heading strong{font-size:13px;gap:8px;min-width:0}
  .scan-count{padding:2px 7px;border-radius:9px;background:#eef2f7;color:#526480;font-size:11px;font-weight:650;font-variant-numeric:tabular-nums}
  .scan-review .dock-pop-body{display:flex;flex-direction:column;min-height:0;gap:0;padding:0;overflow:auto;flex:1}
  .scan-toolbar{display:grid;gap:8px;padding:12px 12px 9px;flex:none}
  .scan-search{position:relative;display:flex;align-items:center}
  .scan-search svg{position:absolute;left:10px;width:16px;height:16px;color:#687892;pointer-events:none}
  .scan-search input{height:35px;padding:7px 10px 7px 34px;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:400}
  .scan-search input::placeholder{color:#718098}
  .scan-generate{display:flex;align-items:center;gap:6px}
  .scan-generate [data-generate]{display:flex;flex:1;min-width:0;align-items:center;justify-content:center;gap:6px;padding:8px 6px;font-weight:600;border-radius:8px;background:#f1f5ff;border-color:#dce6fb;color:#315b9d}
  .scan-generate [data-generate]:hover:not(:disabled){background:#e7efff}
  .scan-generate svg{width:15px;height:15px;flex:none}
  .scan-progress{padding:7px 9px;border-radius:7px;background:#f7f9fc;font-size:11px;line-height:1.5}
  .scan-selection{display:flex;align-items:center;justify-content:space-between;padding:0 12px 8px;gap:6px;border-bottom:1px solid #edf0f5;flex:none}
  .scan-selection button{padding:4px 6px;border:0;background:transparent;color:#526480;font-weight:600;font-size:11px}
  .scan-selection button:hover:not(:disabled){background:#edf3fe;color:#1d51bc}
  .scan-review [data-move-panel]{cursor:grab;touch-action:none;font-size:18px;color:#526480}
  .scan-review [data-move-panel]:active{cursor:grabbing}
  .scan-review .scan-empty{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:7px;padding:22px 12px;color:#64748b;font-size:12px}
  .scan-empty svg{width:27px;height:27px;color:#9aaac1}
  .scan-review ol{overflow:auto;min-height:0;flex:0 1 auto;align-content:start;gap:5px;padding:8px 10px;scrollbar-width:thin}
  .scan-review ol:not(:has(li:not([hidden]))){display:none}
  .scan-review li{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:9px 10px;border:1px solid #e7ecf3;border-radius:8px;background:#fff}
  .scan-review li:hover{background:#f8faff}
  .scan-review li:has([aria-current=true]){border-color:#7898f2;background:#f5f8ff}
  .scan-item-info{display:grid;gap:3px;min-width:0}
  .scan-item-info [data-edit-description]{padding:0;border:0;background:transparent;color:#17233b;text-align:left;font-size:12px;font-weight:650;line-height:1.4;overflow-wrap:anywhere}
  .scan-item-info [data-edit-description]:hover:not(:disabled){color:#315b9d;text-decoration:underline}
  .scan-item-info small{color:#63748a;font-size:10px;line-height:1.4}
  .scan-item-info .scan-provenance{color:#526480}
  .scan-review .scan-include{display:flex;align-items:center;justify-content:center;width:25px;height:25px;cursor:pointer}
  .scan-include input{margin:0;width:15px!important;height:15px;accent-color:#356cd4;cursor:pointer}
  .scan-footer{display:grid;gap:9px;padding:11px 12px;border-top:1px solid #e7ecf3;flex:none;background:#fff}
  .scan-footer p{font-size:11px;line-height:1.5;color:#617189}
  .scan-footer strong{color:#33445e;font-weight:650}
  .scan-footer [data-save]{width:100%;min-height:34px;border-radius:8px;background:#262b3c;color:#fff;border-color:#262b3c;font-size:12px;font-weight:600}
  .scan-footer [data-save]:hover:not(:disabled){background:#373e52}
  .scan-marks{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
  [data-risk="low"]{--risk:#07845d}
  [data-risk="moderate"]{--risk:#ba7000}
  [data-risk="high"]{--risk:#dc4828}
  [data-risk="critical"]{--risk:#b32379}
  [data-risk="unknown"]{--risk:#68758a}
  .scan-marks [data-risk]{stroke:var(--risk);stroke-width:2}
  .scan-risk:not([hidden]){display:flex;flex-wrap:wrap;gap:4px 8px;font-size:11px}
  .scan-risk span::before{content:"";display:inline-block;width:8px;height:8px;margin-right:3px;border-radius:50%;background:var(--risk)}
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
  .scan-description-actions [data-primary]{background:#262b3c;color:white;border-color:transparent}
  .scan-description [hidden],.scan-outline[hidden],[data-cancel-generation][hidden]{display:none}
  [data-edit-description]{text-align:start}
`;
