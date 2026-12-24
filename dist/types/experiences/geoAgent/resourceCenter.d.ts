export declare const resourceCss = "\n.geo-resources{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(max(var(--geo-resource-offset,16px),env(safe-area-inset-bottom)) + 64px);width:min(660px,calc(100vw - 24px));max-height:min(520px,calc(100dvh - 112px - var(--geo-resource-offset,16px)));display:flex;flex-direction:column;gap:12px;pointer-events:auto;background:var(--bg);color:var(--ink);border:1px solid var(--border);border-radius:22px;padding:18px;box-shadow:0 16px 60px #172e5933;z-index:3}\n.geo-resource-heading{display:flex;align-items:center;gap:10px}.geo-resource-heading .geo-mark{width:34px;height:34px}.geo-resource-heading h2{flex:1;font-size:19px;letter-spacing:-.025em}.geo-resource-heading button{min-width:32px;border-radius:10px}\n.geo-resource-tools{display:flex;gap:8px;flex-wrap:wrap}.geo-resource-tools input{flex:1 1 130px;border:1px solid var(--border);padding:7px 12px;border-radius:10px}.geo-resource-tabs{display:flex;gap:3px;align-items:center}.geo-resource-tabs button{font-size:12px;border:0;background:var(--surface);padding:6px 10px}\n.geo-resource-body{overflow:auto;min-height:0;overscroll-behavior:contain}.geo-resource-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.geo-resource-grid button{display:flex;flex-direction:column;align-items:start;gap:6px;text-align:start;min-height:119px;border-radius:14px;padding:12px;background:var(--surface);border:1px solid var(--border);color:var(--ink)}.geo-resource-grid button:hover{border-color:var(--brand)}.geo-resource-grid strong{font-size:13px;overflow-wrap:anywhere}.geo-resource-grid small{font-size:11px;color:var(--muted)}.geo-resource-kind{font-size:10px;font-weight:650;color:var(--brand);text-transform:uppercase;letter-spacing:.03em}\n.geo-resource-article{display:grid;gap:12px}.geo-resource-article h3{font-size:16px;margin:0}.geo-resource-article p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.65}.geo-resource-article-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.geo-resource-article-bar strong{flex:1}.geo-resource-article-bar button{background:var(--brand);color:var(--on-brand);border:0;font-weight:600}.geo-resource-article a{font-size:12px;color:var(--brand)}\n@media(max-width:560px){.geo-resource-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.geo-resources{padding:12px}}@media(max-width:340px){.geo-resource-grid{grid-template-columns:1fr}}\n";
export declare class GeoResourceCenter {
    private request;
    private submit;
    private onClose;
    readonly element: HTMLDivElement;
    private body;
    private tools;
    private search;
    private title;
    private back;
    private catalog;
    private filter;
    private controller?;
    private route;
    constructor(request: (path: string, signal: AbortSignal) => Promise<Response>, submit: (question: string) => Promise<void>, onClose: () => void);
    open(): Promise<void>;
    close(): void;
    private showCatalog;
    private renderGrid;
    private article;
}
