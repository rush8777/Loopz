export const MINIMAL_CHECKLIST_CSS = `
  .movcues-checklist--minimal-layout {
    padding:var(--movcues-theme-spacing,20px);
    font:var(--movcues-font-body-weight,400) var(--movcues-font-body-size,13px)/1.45 var(--movcues-font-body,system-ui);
  }
  .movcues-checklist--minimal-layout :where([data-movcues-checklist-role="title"],[data-movcues-checklist-role="completion-title"]) {
    font-weight:650;
  }
  .movcues-checklist--minimal-layout :where([data-movcues-checklist-role="description"],[data-movcues-checklist-role="completion-description"],[data-movcues-checklist-role="progress"]) {
    color:var(--movcues-muted,#526174);
  }
  .movcues-checklist--minimal-layout :where([data-movcues-checklist-role="progress"]) {
    font-weight:600;
    margin-bottom:5px;
    font-variant-numeric:tabular-nums;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="items"] {
    border-top:1px solid var(--movcues-border,#e2e8f0);
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="items"] > .movcues-cell + .movcues-cell {
    border-top:1px solid var(--movcues-border,#e2e8f0);
  }
  .movcues-widget:where(.movcues-checklist--minimal-layout) .movcues-checklist__item {
    align-items:flex-start;
    gap:10px;
    padding:10px 4px;
    border:0;
    border-radius:var(--movcues-checklist-item-radius,6px);
    background:var(--movcues-checklist-item-bg,transparent);
  }
  .movcues-checklist--minimal-layout .movcues-checklist__item:hover:not([aria-disabled="true"]) {
    background:color-mix(in srgb,var(--movcues-primary,#2563eb) 7%,var(--movcues-checklist-item-bg,transparent));
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-item-role="state"] {
    width:18px;
    height:18px;
    margin-top:1px;
    border-color:var(--movcues-muted,#64748b);
    font-size:11px;
  }
  .movcues-checklist--minimal-layout [data-state="completed"] [data-movcues-checklist-item-role="state"] {
    background:var(--movcues-primary,#2563eb);
    border-color:var(--movcues-primary,#2563eb);
    color:var(--movcues-primary-fg,#fff);
  }
  .movcues-checklist--minimal-layout .movcues-checklist__item[data-state="locked"] {
    opacity:1;
    color:var(--movcues-muted,#526174);
  }
  .movcues-checklist--minimal-layout [data-state="locked"] [data-movcues-checklist-item-role="state"] {
    border-style:dashed;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="collapse"],
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="dismiss"] {
    width:var(--movcues-close-height,28px);
    min-height:var(--movcues-close-height,28px);
    padding:0;
    border:0;
    border-radius:var(--movcues-close-radius,6px);
    background:var(--movcues-close-bg,transparent);
    color:var(--movcues-close-fg,var(--movcues-muted,#526174));
    text-align:center;
  }
  .movcues-checklist--minimal-layout :is([data-movcues-checklist-role="collapse"],[data-movcues-checklist-role="dismiss"]):hover {
    background:var(--movcues-close-bg,var(--movcues-surface,#f1f5f9));
  }
  .movcues-checklist--minimal-layout .movcues-cell:has(> [hidden],> [data-movcues-checklist-role="description"]:empty,> [data-movcues-checklist-role="remaining-count"]:empty) {
    display:none;
  }
  .movcues-checklist--minimal-layout:has([data-movcues-checklist-view="launcher"].is-active) {
    padding:10px 12px;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="launcher-label"] {
    font-weight:650;
  }
  .movcues-checklist--minimal-layout [data-movcues-checklist-role="remaining-count"] {
    min-width:22px;
    padding:2px 5px;
    border-radius:20px;
    background:var(--movcues-surface,#eff4fc);
    text-align:center;
    font-weight:650;
    font-variant-numeric:tabular-nums;
  }
  .movcues-checklist--minimal-layout .movcues-icon {
    display:grid;
    place-items:center;
    width:26px;
    height:26px;
    border-radius:50%;
    background:var(--movcues-primary,#2563eb);
    color:var(--movcues-primary-fg,#fff);
  }
  .movcues-checklist--minimal-layout :is(button,[role="button"]):focus-visible {
    outline:2px solid var(--movcues-focus,var(--movcues-primary,#2563eb));
    outline-offset:1px;
  }
`;

export function setChecklistProgress(checklist: HTMLElement, completed: number, total: number): void {
  checklist.style.setProperty("--movcues-checklist-progress", `${total ? completed / total * 100 : 0}%`);
  const text = checklist.querySelector('[data-movcues-checklist-role="progress"]');
  if (text) text.textContent = `${completed} of ${total} complete`;
  const track = checklist.querySelector(".movcues-checklist-progress-track");
  if (track) {
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", "Checklist progress");
    track.setAttribute("aria-valuemax", String(total));
    track.setAttribute("aria-valuenow", String(completed));
  }
}
