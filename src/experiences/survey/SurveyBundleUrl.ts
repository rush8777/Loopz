import { currentScriptUrl } from "../../core/scriptOrigin";

export function surveyBundleUrl(bundle: "surveys" | "survey-editor"): string | null {
  if (!currentScriptUrl) return null;
  const url = new URL(currentScriptUrl);
  const pattern = bundle === "survey-editor" ? /sdk-editor(\.min)?\.js$/ : /sdk-(?:experiences|editor|theme-preview)(\.min)?\.js$/;
  const file = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
  const match = pattern.exec(file);
  if (!match || match.index !== 0) return null;
  url.pathname = url.pathname.slice(0, -file.length) + `sdk-${bundle}${match[1] ?? ""}.js`;
  return url.href;
}
