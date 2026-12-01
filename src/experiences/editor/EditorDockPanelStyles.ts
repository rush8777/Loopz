export const dockPanelStyles = `
  :host{all:initial;font:14px/1.45 system-ui,sans-serif;color:#17233b}
  *{box-sizing:border-box}
  [data-dock-popup] .dock-pop-body{display:grid;gap:10px}
  [data-dock-popup] .row:last-child:empty{display:none}
  h2,p,ol{margin:0} h2{font-size:15px}
  label{display:grid;gap:5px;font-size:12px;font-weight:600}
  button,input,select,textarea{font:inherit}
  button{padding:6px 9px;border:1px solid #ccd6e4;background:white;color:#21314d;border-radius:6px;cursor:pointer;font-size:12px}
  button:hover{background:#f3f6fc}
  button[aria-pressed=true],button[data-primary]{background:#1d4ed8;color:white;border-color:#1d4ed8}
  button:disabled{opacity:.55;cursor:default}
  button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
  ol{list-style:none;padding:0;display:grid;gap:6px}
  li,fieldset{background:#f7f9fc;border:1px solid #e1e8f3;border-radius:7px;padding:8px}
  fieldset{display:grid;gap:7px;min-width:0;margin:0}
  legend{font-weight:650;font-size:12px}
  form,section{display:grid;gap:8px}
  small{display:block;font-size:11px;color:#43546d;overflow-wrap:anywhere}
  .row{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
  .list-head{display:flex;align-items:baseline;gap:7px;overflow-wrap:anywhere}
  .number{font-weight:700;color:#1d4ed8}
  .warning{color:#8d430c}
  .muted{color:#475b75;font-size:12px}
  input,select,textarea{width:100%;min-width:0;padding:6px 7px;border-radius:6px;border:1px solid #ccd6e4;color:#17233b;background:white}
  textarea{resize:vertical}
  [hidden]{display:none!important}
`;
