import postcss from "postcss";
import type { OnsiteCell } from "../onsite/OnsiteDocument";
import { themeCssIsSafe } from "../runtime/BuilderContentContract";

const idAttribute = /\[data-movcues-(node|block)-id\s*=\s*(?:"([\w-]+)"|'([\w-]+)'|([\w-]+))\s*\]/g;
function identifiers(selector: string): string[] {
  const ids: string[] = [];
  selector.replace(idAttribute, (attribute, _kind, doubleQuoted, singleQuoted, bare) => {
    ids.push(doubleQuoted ?? singleQuoted ?? bare);
    return attribute;
  });
  return ids;
}

function collect(cell: OnsiteCell, ids: Set<string>) {
  ids.add(cell.id);
  if (cell.block) ids.add(cell.block.id);
  cell.children?.forEach(child => collect(child, ids));
}

export function copyPresentationIds(source: OnsiteCell, copy: OnsiteCell, ids = new Map<string, string>()) {
  ids.set(source.id, copy.id);
  if (source.block && copy.block) ids.set(source.block.id, copy.block.id);
  source.children?.forEach((child, index) => {
    if (copy.children?.[index]) copyPresentationIds(child, copy.children[index], ids);
  });
  return ids;
}

export function reconcileWidgetSelectors(css: string, root: OnsiteCell, copies: ReadonlyMap<string, string>): string {
  const sheet = postcss.parse(css);
  const live = new Set<string>();
  collect(root, live);
  let removed = 0;
  let added = 0;
  const originals = new Map<postcss.Rule, string[]>();
  sheet.walkRules(rule => {
    const kept = rule.selectors.filter(selector => identifiers(selector).every(id => live.has(id)));
    removed += rule.selectors.length - kept.length;
    const clones = kept.filter(selector => {
      const ids = identifiers(selector);
      return ids.length && ids.every(id => copies.has(id) && live.has(copies.get(id)!));
    }).map(selector => selector.replace(idAttribute, (_match, kind, doubleQuoted, singleQuoted, bare) =>
      `[data-movcues-${kind}-id="${copies.get(doubleQuoted ?? singleQuoted ?? bare)}"]`));
    if (kept.length) {
      if (clones.length) { originals.set(rule, kept); added += clones.length; }
      if (clones.length || kept.length !== rule.selectors.length) rule.selectors = [...kept, ...clones];
    } else rule.remove();
  });
  if (!removed && !added) return css;
  sheet.walkAtRules(rule => { if (!rule.nodes?.some(node => node.type === "rule")) rule.remove(); });
  let result = sheet.toString().trim();
  // Preserve a valid existing stylesheet if duplicating selectors would put
  // it over the shared safe CSS budget.
  if (added && !themeCssIsSafe(result)) {
    for (const [rule, kept] of originals) rule.selectors = kept;
    result = sheet.toString().trim();
  }
  return result && themeCssIsSafe(result) ? result : sheet.nodes.some(node => node.type !== "comment") ? css : "";
}

export function presentationProperties(css: string, ...elements: Array<HTMLElement | null | undefined>): string[] {
  const found = new Set<string>();
  if (!css) return [];
  postcss.parse(css).walkRules(rule => {
    if (!rule.selectors.some(selector => {
      const elementSelector = selector.replace(/::(?:before|after)\b.*$/i, "");
      try { return elements.some(element => element?.matches(elementSelector) && elementSelector === selector); }
      catch { return false; }
    })) return;
    rule.walkDecls(declaration => { found.add(declaration.prop); });
  });
  return [...found];
}

/** Release just an explicit, local, ID-scoped declaration. Shared rules and shorthands stay intact. */
export function releaseWidgetProperty(css: string, id: string, property: string): string | undefined {
  const sheet = postcss.parse(css);
  let changed = false;
  sheet.walkRules(rule => {
    const exact = rule.selectors.filter(selector => {
      const ids = identifiers(selector);
      return ids.length === 1 && ids[0] === id && /\]\s*$/.test(selector);
    });
    if (!exact.length || !rule.nodes.some(node => node.type === "decl" && node.prop === property)) return;
    const others = rule.selectors.filter(selector => !exact.includes(selector));
    const local = others.length ? rule.cloneAfter({ selector: exact.join(",") }) : rule;
    if (others.length) rule.selectors = others;
    local.walkDecls(property, declaration => { declaration.remove(); changed = true; });
    if (!local.nodes.some(node => node.type === "decl")) local.remove();
  });
  if (!changed) return;
  sheet.walkAtRules(rule => { if (!rule.nodes?.some(node => node.type === "rule")) rule.remove(); });
  const result = sheet.toString().trim();
  return !result || themeCssIsSafe(result) ? result : undefined;
}
