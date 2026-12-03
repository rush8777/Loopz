import { clampPosition } from "./FloatingPosition";

export const PANEL_NAMES = ["top", "right", "bottom", "left"] as const;

export function setRect(element: HTMLElement, left: number, top: number, width: number, height: number): void {
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
}

export function positionSpotlight(panels: HTMLElement[], rect: DOMRectReadOnly): void {
  const viewportWidth = Math.max(0, innerWidth);
  const viewportHeight = Math.max(0, innerHeight);
  const left = clampPosition(rect.left, 0, viewportWidth);
  const right = clampPosition(rect.right, 0, viewportWidth);
  const top = clampPosition(rect.top, 0, viewportHeight);
  const bottom = clampPosition(rect.bottom, 0, viewportHeight);
  const middleHeight = Math.max(0, bottom - top);

  setRect(panels[0], 0, 0, viewportWidth, top);
  setRect(panels[1], right, top, Math.max(0, viewportWidth - right), middleHeight);
  setRect(panels[2], 0, bottom, viewportWidth, Math.max(0, viewportHeight - bottom));
  setRect(panels[3], 0, top, left, middleHeight);
}
