import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const baseline = process.argv[2];
if (!baseline) throw new Error("Pass the rebuilt baseline SDK dist directory.");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const file = "sdk-interface.min.js";
const origin = "https://guidance-benchmark.test";

try {
  for (const [build, directory] of [["baseline", baseline], ["guidance", "dist"]]) {
    const body = await readFile(resolve(directory, file));
    for (const nodes of [1000, 5000, 10000]) {
      const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });
      let network = 0;
      page.on("request", () => network++);
      await page.route(origin + "/**", route => route.request().url().endsWith(file)
        ? route.fulfill({ body, contentType: "text/javascript" })
        : route.fulfill({ contentType: "text/html", body: `<!doctype html><meta charset="utf-8">
            <div id="scroll" style="height:180px;overflow:auto;scroll-padding-top:36px">
              <header style="position:sticky;top:0;background:white">Workspace</header>
              <div id="space" style="height:560px"></div><button data-qa="create-project">Create project</button>
              <div style="height:290px"></div></div><div id="nodes"></div>` }));
      await page.goto(origin);
      await page.locator("#nodes").evaluate((container, count) => {
        const fragment = document.createDocumentFragment();
        for (let index = 0; index < count; index++) fragment.append(document.createElement("span"));
        container.append(fragment);
      }, nodes);
      const loadStart = performance.now();
      await page.addScriptTag({ url: origin + "/" + file });
      const coldLoadMs = performance.now() - loadStart;
      const cdp = await page.context().newCDPSession(page);
      const memory = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        return (await cdp.send("Runtime.getHeapUsage")).usedSize;
      };
      const beforeMemory = await memory();
      const beforeActivationNetwork = network;
      const measurements = await page.evaluate(async ({ immersive }) => {
        const reader = window.__movcuesInterfaceReader__;
        const approved = { selectors: ['[data-qa="create-project"]'], label: "Create project", role: "button" };
        const config = { appearance: { name: "Geo Agent", theme: "light", brandColor: "#2563eb" }, label: approved.label,
          preferences: { mode: "cursor_follow", autoScroll: true, outline: true, backdrop: { enabled: true, opacity: .4 } } };
        const raf = window.requestAnimationFrame.bind(window);
        const cancelRaf = window.cancelAnimationFrame.bind(window);
        const nextFrame = () => new Promise(resolve => raf(resolve));
        const scroller = document.getElementById("scroll");
        const target = scroller.querySelector("button");
        const docQuery = document.querySelectorAll.bind(document);
        const rect = Element.prototype.getBoundingClientRect;
        const offsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
        const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
        const queryTimes = [], setupTimes = [], positionTimes = [], frameTimes = [], backdropTimes = [];
        const pending = new Set(), timers = new Set(), subscriptions = new Set();
        const scheduledInterval = window.setInterval.bind(window), clearInterval = window.clearInterval.bind(window);
        const scheduleTimeout = window.setTimeout.bind(window), clearTimeout = window.clearTimeout.bind(window);
        const listen = window.addEventListener.bind(window), unlisten = window.removeEventListener.bind(window);
        let phase = "", reads = 0, queries = 0, requestedFrames = 0, styleChanges = 0;
        const now = () => performance.now();
        const sample = (samples, value) => samples.push(value);

        window.requestAnimationFrame = fn => {
          const id = raf(timestamp => {
            pending.delete(id);
            const start = now();
            fn(timestamp);
            if (phase === "pointer") sample(positionTimes, now() - start);
            if (phase === "scroll") sample(backdropTimes, now() - start);
          });
          requestedFrames++;
          pending.add(id);
          return id;
        };
        window.cancelAnimationFrame = id => { pending.delete(id); cancelRaf(id); };
        window.setInterval = (fn, time, ...args) => {
          const id = scheduledInterval(fn, time, ...args);
          timers.add(id);
          return id;
        };
        window.clearInterval = id => { timers.delete(id); clearInterval(id); };
        window.setTimeout = (fn, time, ...args) => {
          const id = scheduleTimeout(() => { timers.delete(id); fn(...args); }, time);
          timers.add(id);
          return id;
        };
        window.clearTimeout = id => { timers.delete(id); clearTimeout(id); };
        window.addEventListener = (name, listener, options) => {
          subscriptions.add(listener);
          options?.signal?.addEventListener("abort", () => subscriptions.delete(listener), { once: true });
          listen(name, listener, options);
        };
        window.removeEventListener = (name, listener, options) => { subscriptions.delete(listener); unlisten(name, listener, options); };
        document.querySelectorAll = selector => {
          const start = now();
          const result = docQuery(selector);
          if (selector === approved.selectors[0]) {
            sample(queryTimes, now() - start);
            if (phase === "pointer") queries++;
          }
          return result;
        };
        Element.prototype.getBoundingClientRect = function () {
          if (phase === "pointer") reads++;
          return rect.call(this);
        };
        for (const [name, original] of [["offsetWidth", offsetWidth], ["offsetHeight", offsetHeight]]) {
          Object.defineProperty(HTMLElement.prototype, name, { ...original,
            get() { if (phase === "pointer") reads++; return original.get.call(this); } });
        }
        const activate = () => {
          const controller = new AbortController();
          const start = now();
          const shown = reader.highlight(approved, "#2563eb", controller.signal, () => {}, immersive ? config : undefined);
          sample(setupTimes, now() - start);
          if (!shown) throw new Error("Fixture target was not accepted.");
          return controller;
        };

        const start = now();
        let controller = activate();
        await nextFrame();
        const coldActivationMs = now() - start;
        const scrolled = scroller.scrollTop;
        const overlay = document.querySelector("[data-movcues-target-highlight]");
        const instruction = overlay.shadowRoot.querySelector("[data-movcues-guidance-instruction]");
        const observer = new MutationObserver(records => { if (phase === "pointer") styleChanges += records.length; });
        if (instruction) observer.observe(instruction, { attributes: true, attributeFilter: ["style"] });
        await nextFrame();
        await nextFrame();
        const active = { listeners: subscriptions.size, timers: timers.size };
        const beforePointerFrames = requestedFrames;
        for (let index = 0; index < 20; index++) {
          phase = "pointer";
          const frameStart = now();
          for (let burst = 0; burst < 12; burst++) {
            window.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse",
              clientX: 250 + index * 14 + burst, clientY: 110 + burst }));
          }
          await nextFrame();
          sample(frameTimes, now() - frameStart);
        }
        const scheduledForPointer = requestedFrames - beforePointerFrames;
        phase = "";
        const beforeIdle = requestedFrames;
        await nextFrame();
        await nextFrame();
        const idleFrames = requestedFrames - beforeIdle;
        phase = "scroll";
        for (let index = 0; index < 8; index++) {
          scroller.scrollTop = scrolled + (index + 1) * 5;
          await nextFrame();
        }
        phase = "";
        observer.disconnect();
        controller.abort();
        for (let cycle = 0; cycle < 30; cycle++) {
          controller = activate();
          controller.abort();
        }
        await nextFrame();
        const after = { listeners: subscriptions.size, timers: timers.size, frames: pending.size,
          overlays: document.querySelectorAll("[data-movcues-target-highlight]").length,
          cursor: target.style.cursor };
        const phases = [];
        window.setInterval = (fn, interval) => scheduledInterval(() => {
          const started = now();
          fn();
          phases.push(now() - started);
        }, interval);
        controller = activate();
        await new Promise(resolve => scheduleTimeout(resolve, 550));
        controller.abort();

        const semantic = [];
        for (let i = 0; i < 8; i++) {
          controller = new AbortController();
          const start = now();
          const accepted = reader.highlight({ ...approved, selectors: [] }, "#2563eb", controller.signal, () => {},
            immersive ? config : undefined);
          semantic.push({ accepted, milliseconds: now() - start });
          controller.abort();
        }

        const summary = values => {
          const ordered = [...values].sort((a, b) => a - b);
          const at = percentile => +ordered[Math.max(0, Math.ceil(ordered.length * percentile) - 1)]?.toFixed(3);
          return ordered.length ? { p50: at(.5), p95: at(.95), n: ordered.length } : null;
        };
        return { coldActivationMs, scrolled, warmSetupMs: summary(setupTimes.slice(1)), approvedSelectorMs: summary(queryTimes),
          pointerJsMs: summary(positionTimes), frameWallMs: summary(frameTimes), scrollUpdateJsMs: summary(backdropTimes), validitySweepMs: summary(phases),
          semanticMs: summary(semantic.map(sample => sample.milliseconds)), semanticAccepted: semantic[0].accepted,
          scheduledForPointer, idleFrames, queries, reads, styleChanges, active, after };
      }, { immersive: build === "guidance" });
      const usageDeltaBytes = (await memory()) - beforeMemory;
      let smoothActivationMs;
      if (build === "guidance") {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const started = await page.evaluate(() => {
          document.getElementById("scroll").scrollTop = 0;
          const target = { selectors: ['[data-qa="create-project"]'], label: "Create project", role: "button" };
          const start = performance.now();
          window.__movcuesInterfaceReader__.highlight(target, "#2563eb", new AbortController().signal, () => {}, {
            appearance: { name: "Geo Agent", theme: "light", brandColor: "#2563eb" }, label: target.label,
            preferences: { mode: "cursor_follow", autoScroll: true, outline: true, backdrop: { enabled: true, opacity: .4 } },
          });
          return start;
        });
        await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-movcues-guidance]")).visibility === "visible");
        smoothActivationMs = await page.evaluate(start => +(performance.now() - start).toFixed(2), started);
      }
      console.log(JSON.stringify({ build, nodes, browser: browser.version(), coldLoadMs: +coldLoadMs.toFixed(2),
        usageDeltaBytes, smoothActivationMs, activationNetworkRequests: network - beforeActivationNetwork, ...measurements }));
      await page.close();
    }
  }
} finally {
  await browser.close();
}
