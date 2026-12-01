export function coarsePosition(element: Element) {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || rect.right <= 0 || rect.bottom <= 0 ||
    rect.top >= window.innerHeight || rect.left >= window.innerWidth) return undefined;
  if (element.closest('dialog,[role="dialog"]')) return "dialog";
  if (element.closest('aside,[role="complementary"]')) return "sidebar";
  if (element.closest("footer")) return "footer";
  if (rect.top > window.innerHeight / 3) return "center";
  const x = (rect.left + rect.right) / 2 / window.innerWidth;
  return x < 1 / 3 ? "top-left" : x > 2 / 3 ? "top-right" : "top-center";
}
