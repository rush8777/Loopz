type Skill = { id: string; name: string; description: string; mode: "guide" | "execute" };
type Doc = { id: string; title: string; url: string | null };
type Article = Doc & { sections: { heading: string | null; content: string }[]; truncated: boolean };
type Catalog = { skills: Skill[]; documents: Doc[] };
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") => {
  const el = document.createElement(tag); el.textContent = text; el.className = cls; return el;
};
const button = (text: string, fn: () => void, cls = "") => {
  const el = node("button", text, cls); el.type = "button"; el.addEventListener("click", fn); return el;
};

export const resourceCss = `
.geo-resources{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(max(var(--geo-resource-offset,16px),env(safe-area-inset-bottom)) + 64px);width:min(660px,calc(100vw - 24px));max-height:min(520px,calc(100dvh - 112px - var(--geo-resource-offset,16px)));display:flex;flex-direction:column;gap:12px;pointer-events:auto;background:var(--bg);color:var(--ink);border:1px solid var(--border);border-radius:22px;padding:18px;box-shadow:0 16px 60px #172e5933;z-index:3}
.geo-resource-heading{display:flex;align-items:center;gap:10px}.geo-resource-heading .geo-mark{width:34px;height:34px}.geo-resource-heading h2{flex:1;font-size:19px;letter-spacing:-.025em}.geo-resource-heading button{min-width:32px;border-radius:10px}
.geo-resource-tools{display:flex;gap:8px;flex-wrap:wrap}.geo-resource-tools input{flex:1 1 130px;border:1px solid var(--border);padding:7px 12px;border-radius:10px}.geo-resource-tabs{display:flex;gap:3px;align-items:center}.geo-resource-tabs button{font-size:12px;border:0;background:var(--surface);padding:6px 10px}
.geo-resource-body{overflow:auto;min-height:0;overscroll-behavior:contain}.geo-resource-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.geo-resource-grid button{display:flex;flex-direction:column;align-items:start;gap:6px;text-align:start;min-height:119px;border-radius:14px;padding:12px;background:var(--surface);border:1px solid var(--border);color:var(--ink)}.geo-resource-grid button:hover{border-color:var(--brand)}.geo-resource-grid strong{font-size:13px;overflow-wrap:anywhere}.geo-resource-grid small{font-size:11px;color:var(--muted)}.geo-resource-kind{font-size:10px;font-weight:650;color:var(--brand);text-transform:uppercase;letter-spacing:.03em}
.geo-resource-article{display:grid;gap:12px}.geo-resource-article h3{font-size:16px;margin:0}.geo-resource-article p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.65}.geo-resource-article-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.geo-resource-article-bar strong{flex:1}.geo-resource-article-bar button{background:var(--brand);color:var(--on-brand);border:0;font-weight:600}.geo-resource-article a{font-size:12px;color:var(--brand)}

/* Resource center follows the configured dock finish and accent. */
.geo-resources{background:var(--resource-bg,var(--bg));color:var(--resource-ink,var(--ink));border-color:var(--resource-border,var(--border));border-radius:var(--geo-resource-radius,22px);padding:22px;gap:16px}
.geo-resources[data-preset="dark"]{--resource-bg:#253044;--resource-ink:#f5f7fc;--resource-muted:#c7d0df;--resource-border:#ffffff24;--resource-card:#ffffff0d}
.geo-resources[data-preset="gradient"]{--resource-bg:linear-gradient(115deg,#253044,#314a79);--resource-ink:#f5f7fc;--resource-muted:#c7d0df;--resource-border:#ffffff35;--resource-card:#ffffff0d}
.geo-resources[data-preset="glass"]{--resource-bg:#233149e8;--resource-ink:#f5f7fc;--resource-muted:#c7d0df;--resource-border:#ffffff35;--resource-card:#ffffff0d;backdrop-filter:blur(18px)}
.geo-resources[data-preset="light"]{--resource-bg:#fff;--resource-ink:#172033;--resource-muted:#54647d;--resource-border:#d7deea;--resource-card:#f4f6fa}
.geo-resource-heading h2{font-size:20px;font-weight:650}.geo-resource-heading button{background:var(--resource-card,var(--surface));color:var(--resource-ink,var(--ink));border-color:var(--resource-border,var(--border))}
.geo-resource-tools input{background:var(--resource-card,var(--surface));color:var(--resource-ink,var(--ink));border-color:var(--resource-border,var(--border))}
.geo-resource-tools input::placeholder{color:var(--resource-muted,var(--muted))}
.geo-resource-tabs button{color:var(--resource-muted,var(--muted));background:transparent;border-radius:999px}
.geo-resource-tabs button[aria-pressed="true"]{background:var(--resource-card,var(--surface));color:var(--resource-ink,var(--ink));box-shadow:inset 0 0 0 1px var(--resource-border,var(--border))}
.geo-resource-grid{gap:12px}.geo-resource-grid button{min-height:142px;padding:16px;gap:10px;border-radius:16px;background:var(--resource-card,var(--surface));border-color:var(--resource-border,var(--border));color:var(--resource-ink,var(--ink));transition:border-color 150ms ease,transform 150ms ease}
.geo-resource-grid button:hover{transform:translateY(-2px);border-color:var(--brand)}.geo-resource-grid small{color:var(--resource-muted,var(--muted));line-height:1.5}.geo-resource-grid strong{font-size:14px}
.geo-resource-article{gap:16px;max-width:65ch;margin:auto}.geo-resource-article p{font-size:14px;line-height:1.75;color:var(--resource-ink,var(--ink))}.geo-resource-article h3{font-size:17px;margin:8px 0 0}.geo-resource-article-bar{padding-bottom:14px;border-bottom:1px solid var(--resource-border,var(--border))}
.geo-resource-article-bar button{border-radius:999px;padding:9px 16px}.geo-resource-article a{display:inline-flex;justify-self:start;padding:8px 12px;border:1px solid var(--resource-border,var(--border));border-radius:10px;color:var(--resource-ink,var(--ink));text-decoration:none}
@media(prefers-reduced-motion:reduce){.geo-resource-grid button{transition:none}}
.geo-dock .geo-resources:not([hidden]){position:relative;left:auto;bottom:auto;transform:none;width:100%;height:min(430px,max(0px,calc(100dvh - max(var(--geo-dock-offset,16px),env(safe-area-inset-bottom)) - 68px)));max-height:none;border:0;border-radius:0;box-shadow:none;background:transparent;backdrop-filter:none}
.geo-dock[data-resource-open="true"] .geo-dock-conversation{display:none!important}
/* A compact single-column list keeps titles legible at dock width. */
.geo-resource-body{scrollbar-width:none;-ms-overflow-style:none}.geo-resource-body::-webkit-scrollbar{display:none}
.geo-resource-grid{display:flex;flex-direction:column;gap:6px}
.geo-resource-grid button{display:flex;flex-direction:row;align-items:center;min-height:46px;padding:11px 14px;border-radius:11px;gap:8px;background:transparent}
.geo-resource-grid button strong{flex:1;min-width:0;line-height:1.4}
.geo-resource-grid button::after{content:"→";color:var(--resource-muted,var(--muted));font-size:15px}
.geo-resource-grid button:hover{transform:none;background:color-mix(in srgb,var(--resource-ink,var(--ink)) 12%,transparent)}
@media(max-width:560px){.geo-resources{padding:16px}}

`;

export class GeoResourceCenter {
  readonly element = node("div", "", "geo-resources");
  private body = node("div", "", "geo-resource-body");
  private tools = node("div", "", "geo-resource-tools");
  private search = node("input");
  private title = node("h2", "Explore Geo");
  private back = button("Back", () => this.showCatalog());
  private catalog: Catalog = { skills: [], documents: [] };
  private filter: "all" | "skills" | "documents" = "all";
  private controller?: AbortController;
  private route = "";
  constructor(private request: (path: string, signal: AbortSignal) => Promise<Response>,
    private submit: (question: string) => Promise<void>, private onClose: () => void) {
    this.element.hidden = true;
    this.element.setAttribute("role", "region"); this.element.setAttribute("aria-label", "Geo resource center");
    const heading = node("div", "", "geo-resource-heading");
    heading.append(this.title, this.back);
    this.search.placeholder = "Search skills and docs"; this.search.setAttribute("aria-label", "Search resources");
    this.search.addEventListener("input", () => this.renderGrid());
    const tabs = node("div", "", "geo-resource-tabs");
    for (const [key, label] of [["all", "All"], ["skills", "Skills"], ["documents", "Docs"]] as const) {
      const tab = button(label, () => { this.filter = key; this.renderGrid(); });
      tab.dataset.filter = key; tabs.append(tab);
    }
    this.tools.append(this.search, tabs);
    this.element.append(heading, this.tools, this.body);
    this.element.addEventListener("keydown", event => { if (event.key === "Escape") { event.stopPropagation(); this.close(); } });
  }
  async open() {
    this.controller?.abort();
    const controller = this.controller = new AbortController();
    this.route = location.href;
    this.element.hidden = false; this.tools.hidden = false; this.back.hidden = true;
    this.title.textContent = "Explore Geo"; this.body.replaceChildren(node("p", "Loading resources…"));
    this.search.focus();
    try {
      const catalog: Catalog = await (await this.request("/resources", controller.signal)).json();
      if (controller.signal.aborted || this.route !== location.href) return;
      this.catalog = catalog; this.renderGrid();
    } catch { if (!controller.signal.aborted) this.body.replaceChildren(node("p", "Couldn’t load resources."), button("Retry", () => void this.open())); }
  }
  close() { this.controller?.abort(); if (!this.element.hidden) { this.element.hidden = true; this.onClose(); } }
  private showCatalog() { this.controller?.abort(); this.title.textContent = "Explore Geo"; this.tools.hidden = false; this.back.hidden = true; this.renderGrid(); this.search.focus(); }
  private renderGrid() {
    for (const tab of this.tools.querySelectorAll("button")) tab.setAttribute("aria-pressed", String(tab.dataset.filter === this.filter));
    const term = this.search.value.trim().toLowerCase();
    const grid = node("div", "", "geo-resource-grid");
    const card = (kind: string, title: string, description: string, action: () => void) => {
      if (!(title + " " + description).toLowerCase().includes(term)) return;
      const el = button("", action); el.append(node("strong", title)); el.setAttribute("aria-label", title); grid.append(el);
    };
    if (this.filter !== "documents") for (const skill of this.catalog.skills) card(skill.mode === "execute" ? "Action" : "Skill", skill.name, skill.description, () => {
      this.close(); void this.submit((skill.mode === "execute" ? "Do this for me: " : "Guide me through: ") + skill.name).catch(() => {});
    });
    if (this.filter !== "skills") for (const doc of this.catalog.documents) card("Document", doc.title, "Read article", () => void this.article(doc));
    this.body.replaceChildren(grid.childElementCount ? grid : node("p", "No matching resources."));
  }
  private async article(doc: Doc) {
    this.controller?.abort(); const controller = this.controller = new AbortController();
    this.tools.hidden = true; this.back.hidden = false; this.title.textContent = doc.title;
    this.body.replaceChildren(node("p", "Loading article…")); this.back.focus();
    try {
      const article: Article = await (await this.request("/resources/" + encodeURIComponent(doc.id), controller.signal)).json();
      if (controller.signal.aborted || this.route !== location.href) return;
      const content = node("div", "", "geo-resource-article");
      const bar = node("div", "", "geo-resource-article-bar");
      bar.append(node("strong", "Documentation"), button("Guide me", () => { this.close(); void this.submit("Guide me using the documentation: " + article.title).catch(() => {}); }));
      content.append(bar);
      let heading = "";
      for (const section of article.sections) { if (section.heading && section.heading !== heading) { heading = section.heading; content.append(node("h3", heading)); } for (const paragraph of section.content.split(/\n\s*\n/)) {
        if (paragraph.trim()) content.append(node("p", paragraph.trim()));
      } }
      if (article.truncated) content.append(node("p", "This preview is limited. Open the original article for the full content."));
      if (article.url) { try { const url = new URL(article.url); if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) { const link = node("a", "Open original article"); link.href = url.href; link.target = "_blank"; link.rel = "noopener noreferrer"; content.append(link); } } catch { /* Invalid URL */ } }
      this.body.replaceChildren(content); this.body.scrollTop = 0;
    } catch { if (!controller.signal.aborted) this.body.replaceChildren(node("p", "Couldn’t load this article."), button("Retry", () => void this.article(doc))); }
  }
}
