import { isStrictlyExcluded } from "../../dom/StrictSemantics";

// Draw only visible layout and reviewed labels. Never copy arbitrary text,
// input values, images, or the page DOM into the uploaded thumbnail.
const skip = [
  "[data-movcues-editor]", "[data-movcues-geo-agent]", "[data-movcues-experience-root]",
  "[data-movcues-private]", "[data-movcues-no-capture]", "[contenteditable]",
  "input", "textarea", "select", "option", "iframe", "canvas", "video", "img", "svg",
  "tbody", "td", "[role=row]", "[role=gridcell]", "script", "style", "template",
].join(",");

export function renderPreview(labels: ReadonlyMap<Element, string>) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!width || !height) return;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 800 / width, 600 / height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const drawing = canvas.getContext("2d");
  if (!drawing) return;
  const context = drawing;
  context.scale(scale, scale);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);

  let remaining = 1200;
  function paint(element: Element, depth: number) {
    if (depth > 40 || remaining-- <= 0 || element.matches(skip) || isStrictlyExcluded(element, true)) return;
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility !== "visible" || style.opacity === "0") return;
    const box = element.getBoundingClientRect();
    if (box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 && box.left < width && box.top < height) {
      const { left, top, width: w, height: h } = box;
      const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, w / 2, h / 2);
      context.beginPath();
      context.roundRect(left, top, w, h, radius);
      context.fillStyle = style.backgroundColor;
      context.fill();
      if (parseFloat(style.borderTopWidth)) {
        context.strokeStyle = style.borderTopColor;
        context.lineWidth = parseFloat(style.borderTopWidth);
        context.stroke();
      }
      const label = labels.get(element);
      if (label && !element.querySelector("[data-movcues-private],[data-movcues-no-capture],input,textarea,select,[contenteditable]")) {
        context.save();
        context.clip();
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.fillStyle = style.color;
        context.textBaseline = "middle";
        const offset = parseFloat(style.paddingLeft) || 0;
        context.fillText(label, left + offset, top + h / 2, Math.max(1, w - offset));
        context.restore();
        return;
      }
    }
    for (const child of element.children) {
      if (remaining <= 0) break;
      paint(child, depth + 1);
    }
  }
  paint(document.body, 0);
  const image = canvas.toDataURL("image/jpeg", 0.75);
  if (image.startsWith("data:image/jpeg;base64,") && image.length <= 131094) return image;
}
