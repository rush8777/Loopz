/** Runtime mirror of the backend-authoritative builder security contract. */
export const BUILDER_ALLOWED_TAGS = new Set(["DIV", "SECTION", "HEADER", "H1", "H2", "H3", "H4", "P", "SPAN", "BR", "BUTTON", "IMG", "HR", "LABEL", "STRONG", "EM", "U", "A", "UL", "OL", "LI"]);
export const BUILDER_SURVEY_INPUT_TAGS = new Set(["INPUT", "TEXTAREA"]);
export const BUILDER_ALLOWED_ATTRIBUTES = new Set(["class", "id", "title", "role", "aria-label", "aria-live", "aria-hidden", "aria-pressed", "aria-required", "alt", "src", "href", "target", "rel", "width", "height", "type", "placeholder", "maxlength", "data-movcues-action-id", "data-movcues-content", "data-movcues-theme-slot", "data-movcues-themed-presentation", "data-movcues-widget-type", "data-movcues-document-version", "data-movcues-node-id", "data-movcues-block-id", "data-movcues-sizing", "data-movcues-responsive-stack", "data-movcues-question-id", "data-movcues-question-type", "data-movcues-question-input", "data-movcues-option-id", "data-movcues-survey-action", "data-movcues-survey-controls", "data-movcues-survey-progress", "data-movcues-survey-progress-bar", "data-movcues-survey-step-id", "data-movcues-checklist-role", "data-movcues-checklist-item-id", "data-movcues-checklist-item-role", "data-movcues-checklist-view"]);
export const BUILDER_BLOCKED_TAGS = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|TEXTAREA|SELECT|VIDEO|AUDIO|SOURCE)$/i;
export const BUILDER_UNSAFE_CSS = /@(?:import|charset|namespace|layer|supports|keyframes)\b|expression\s*\(|javascript\s*:|behavior\s*:|-moz-binding|(?:^|[;{}])\s*(?:animation|transition)\s*:|url\s*\(/i;

export function builderImageUrlIsSafe(value: string): boolean { return !value || (!/[\u0000-\u0020\u007f]/.test(value) && /^(https?:\/\/|data:image\/(?:png|gif|jpeg|webp);base64,|\/)/i.test(value)); }
export function builderLinkUrlIsSafe(value: string): boolean { return !/[\u0000-\u001f\u007f]/.test(value) && /^(https?:\/\/|mailto:|tel:|\/|#|\?|\.\.?\/)/i.test(value.trim()); }
export function builderInputTypeIsSafe(value: string): boolean { return ["text", "radio", "checkbox", "number"].includes(value.toLowerCase()); }
export function safeScopedBuilderCss(input: string): string | null {
  const css = input.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  if (BUILDER_UNSAFE_CSS.test(css)) return null;
  const rule = /([^{}]+)\{/g; let match: RegExpExecArray | null;
  while ((match = rule.exec(css)) !== null) {
    const prelude = match[1].trim();
    if (!prelude || prelude.startsWith("@")) continue;
    if (prelude.split(",").some((selector: string) => !selector.trim().includes(".movcues-widget"))) return null;
  }
  return css;
}
// Keep this boundary synchronized with the SDK's reusable theme validation.
const themePaint = /^(?:background(?:-color|-image|-position|-size|-repeat)?|color|border(?:-(?:top|bottom|left|right|color|width|style|radius))?|border-(?:top|bottom)-(?:left|right)-radius|box-shadow|text-shadow|outline(?:-color|-width|-style|-offset)?|accent-color|backdrop-filter)$/;
const themeType = /^(?:font(?:-family|-size|-weight|-style)?|line-height|letter-spacing|text-(?:align|transform|decoration|wrap|underline-offset)|white-space|overflow-wrap)$/;
const themeLayout = /^(?:display|box-sizing|gap|row-gap|column-gap|padding(?:-(?:inline|block|left|right|top|bottom))?|margin(?:-(?:inline|block|left|right|top|bottom))?|grid-template-(?:columns|rows|areas)|grid-(?:column|row|area|auto-columns|auto-rows)|(?:align|justify|place)-(?:items|content|self)|flex(?:-direction|-wrap|-grow|-shrink|-basis)?|min-(?:width|height)|max-width|width|aspect-ratio)$/;

export function themeCssIsSafe(input: string): boolean {
  // Restrict declarations before any sheet can reach the host application.
  const stripped = input.replace(/\/\*[\s\S]*?\*\//g, " ");
  if (input.length > 5000 || /[\\<@]|\/\*|!\s*important|(?:url|image(?:-set)?|src|attr|element|paint|expression)\s*\(/i.test(stripped.replace(/@media\s*(?=\()/g, ""))) return false;
  const media = /@media\s*\(\s*(?:(?:min|max)-width:\s*\d{2,4}px|prefers-reduced-motion:\s*reduce)\s*\)\s*\{/g;
  const css = stripped.replace(media, "\n");
  if (css.includes("@")) return false;
  // A media wrapper contributes a closing brace. No other text may remain outside a parsed rule.
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  if (css.replace(rule, "").replace(/}/g, "").trim()) return false;
  let count = 0;
  let match: RegExpExecArray | null;
  while ((match = rule.exec(css)) !== null) {
    const [, selectors, body] = match;
    const selectorList = selectors.trim().split(",");
    if (selectorList.some(selector => !/^\.movcues-widget(?=$|[\s.:[>])(?:[\w\s.:[\]="'>-]|::(?:before|after))*$/.test(selector.trim())
      || /:(?:host|has|not|is|where|slotted|part|visited)\b/i.test(selector))) return false;
    for (const declaration of body.split(";")) {
      if (!declaration.trim()) continue;
      const match = /^\s*([a-z-]+)\s*:\s*([^;]+?)\s*$/.exec(declaration);
      if (!match || ++count > 100) return false;
      const [, property, value] = match;
      if (/[!{}@]|\b(?:inherit|initial|unset|revert(?:-layer)?)\b/i.test(value)) return false;
      if (property === "content" && selectorList.every(selector => /::(?:before|after)\s*$/.test(selector)) && /^(?:""|'')$/.test(value)) continue;
      if (property === "position" && value === "relative") continue;
      if (property === "height" && /^\d{1,3}px$/.test(value) && parseFloat(value) > 0 && parseFloat(value) <= 240 &&
        selectorList.every(value => /::(?:before|after)\s*$/.test(value))) continue;
      if (!themePaint.test(property) && !themeType.test(property) && !themeLayout.test(property)) return false;
      if (property === "display" && !/^(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid)$/.test(value)) return false;
      if (property === "font-size" && (value.match(/\d+(?:\.\d+)?px/g) ?? []).some(size => parseFloat(size) < 10)) return false;
      if (/^(?:font|line-height|flex)/.test(property) && /\b(?:0(?:[a-z%]+)?|reverse)\b/i.test(value)) return false;
      if (themeLayout.test(property) && (/(?:^|[^\w-])-\d|\b(?:calc|clamp|var)\s*\(|\d(?:vw|vh|dvh|svh|lvh)\b/i.test(value)
        || (value.match(/\d+(?:\.\d+)?/g) ?? []).some(number => Number(number) > 960))) return false;
    }
  }
  return count > 0;
}

// Used only to detect whether an experience still has its original template markup and CSS.
export function defaultThemeLayoutKey(html: string, css: string): number {
  let key = 2166136261;
  const structure = html.replace(/>[^<]+</g, "><");
  for (const value of [structure, css]) for (let index = 0; index < value.length; index++) {
    key = Math.imul(key ^ value.charCodeAt(index), 16777619);
  }
  return key >>> 0;
}
