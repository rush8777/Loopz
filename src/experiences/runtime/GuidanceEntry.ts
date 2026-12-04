export function localEntry(path: unknown, origin: string): URL | null {
  if (typeof path !== "string" || !/^\/(?!\/)/.test(path) || /[\\\u0000-\u0020\u007f]/.test(path) || path.length > 1000) return null;
  try {
    const url = new URL(path, origin);
    return url.origin === origin && !url.username && !url.password && !url.search &&
      (!url.hash || (url.hash.startsWith("#/") && !url.hash.includes("?"))) ? url : null;
  } catch { return null; }
}

export function canRestoreGuidance(value: { entry?: string; navigationApproved?: boolean }): boolean {
  if (!value.entry) return true;
  const destination = value.navigationApproved && localEntry(value.entry, location.origin);
  return Boolean(destination && destination.pathname + destination.hash === location.pathname + location.hash.split("?")[0]);
}
