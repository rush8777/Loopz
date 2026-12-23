/// <reference types="vite/client" />
import staticBlob from "./assets/static.webp";
import thinkingBlob from "./assets/thinking.webp";

/** Original Movcues landing-page assets, embedded in the lazy Geo bundle. */
export function createGeoMark(className = "") {
  const mark = document.createElement("span");
  mark.className = `geo-mark ${className}`.trim();
  mark.setAttribute("aria-hidden", "true");
  const fallback = document.createElement("span");
  fallback.className = "geo-mark-fallback";
  const picture = document.createElement("picture");
  const source = document.createElement("source");
  source.media = "not all";
  source.srcset = thinkingBlob;
  const image = document.createElement("img");
  image.alt = "";
  image.width = image.height = 96;
  image.decoding = "async";
  image.addEventListener("load", () => { mark.dataset.loaded = ""; });
  image.addEventListener("error", () => {
    delete mark.dataset.loaded;
    source.media = "not all";
    mark.dataset.animationFailed = "";
  });
  picture.append(source, image);
  mark.append(fallback, picture);
  image.src = staticBlob;
  return mark;
}

export function setGeoMarkWorking(mark: HTMLElement, working: boolean) {
  mark.dataset.working = String(working);
  const source = mark.querySelector("source");
  if (source) source.media = working && !document.hidden && !mark.hasAttribute("data-animation-failed")
    ? "(prefers-reduced-motion: no-preference)" : "not all";
}

export const companionCss = `
.geo-mark{position:relative;display:inline-grid;place-items:center;flex:none;width:34px;height:34px;color:var(--brand);vertical-align:middle}
.geo-mark picture,.geo-mark img{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:contain;border-radius:0}
.geo-mark img{opacity:0}.geo-mark[data-loaded] img{opacity:1}.geo-mark[data-loaded] .geo-mark-fallback{visibility:hidden}
.geo-mark-fallback{display:grid;place-items:center;width:70%;height:70%;border-radius:50%;background:var(--brand);color:var(--on-brand);font-size:13px;font-weight:700}.geo-mark-fallback::before{content:"G"}
`;
