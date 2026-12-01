import { currentScriptUrl } from "./scriptOrigin";

export type SdkBundle = "experiences" | "editor" | "geo-agent" | "interface" | "interface-scan";

const pendingLoads = new Map<string, Promise<unknown | null>>();

/**
 * Derives a stable sibling artifact from the core script URL. Readable
 * sdk.js loads readable siblings; sdk.min.js and the public v1.js alias
 * load minified siblings.
 */
export function deriveSiblingBundleUrl(scriptUrl: string | null, bundle: SdkBundle): string | null {
  if (!scriptUrl) return null;

  try {
    const url = new URL(scriptUrl, typeof location === "undefined" ? undefined : location.href);
    const parts = url.pathname.split("/");
    const file = parts[parts.length - 1] ?? "";
    const experienceSibling = bundle === "geo-agent" && /^sdk-experiences(?:\.min)?\.js$/.test(file);
    const geoSibling = bundle === "interface" && /^sdk-geo-agent(?:\.min)?\.js$/.test(file);
    const readable = file === "sdk.js" || file === "sdk-experiences.js" || file === "sdk-geo-agent.js";

    if (!experienceSibling && !geoSibling && file !== "sdk.js" && file !== "sdk.min.js" && file !== "v1.js" && file !== "v1.min.js") {
      return null;
    }

    parts[parts.length - 1] = `sdk-${bundle}${readable ? "" : ".min"}.js`;
    url.pathname = parts.join("/");
    return url.href;
  } catch {
    return null;
  }
}

export function sdkBundleUrl(bundle: SdkBundle, overrideUrl?: string): string | null {
  return overrideUrl || deriveSiblingBundleUrl(currentScriptUrl, bundle);
}

/**
 * Loads an SDK-owned script without allowing network or initialization
 * failures to escape into the host application. Concurrent callers and
 * duplicate SDK instances share an existing matching script element.
 */
export function loadSdkBundle<T>(
  url: string | null,
  globalCheck: () => T | undefined,
  label: string,
  options?: { timeoutMs: number },
): Promise<T | null> {
  const available = globalCheck();
  if (available) return Promise.resolve(available);
  if (!url || typeof document === "undefined") return Promise.resolve(null);

  const existingPromise = pendingLoads.get(url) as Promise<T | null> | undefined;
  if (existingPromise) return existingPromise;

  const promise = new Promise<T | null>((resolve) => {
    const selector = `script[data-movcues-bundle-url="${escapeAttribute(url)}"]`;
    const existing = document.querySelector<HTMLScriptElement>(selector);
    const script = existing ?? document.createElement("script");
    let settled = false;
    const timer = options ? setTimeout(() => finish(null), options.timeoutMs) : undefined;

    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
      if (!value && options) {
        script.remove();
        pendingLoads.delete(url);
      }
      resolve(value);
    };

    const onLoad = () => finish(globalCheck() ?? null);
    const onError = () => {
      // eslint-disable-next-line no-console
      console.warn(`[Analytics] failed to load ${label} bundle from ${url}`);
      finish(null);
    };
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });

    if (!existing) {
      script.src = url;
      script.async = true;
      script.dataset.movcuesBundleUrl = url;
      (document.head ?? document.documentElement).appendChild(script);
    }
  });

  pendingLoads.set(url, promise);
  return promise;
}

function escapeAttribute(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  return value.replace(/["\\]/g, "\\$&");
}
