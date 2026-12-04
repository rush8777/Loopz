import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const baseline = process.argv[3] === 'no-geo';
const browserName = process.argv[4] ?? 'chromium';
const measureSpa = process.env.BENCH_SPA === '1';
const runs = Number(process.env.BENCH_SAMPLES ?? 12);
const definition = {
  "content": {
    "heading": "A helpful message",
    "body": "Add a concise message for your visitors."
  },
  "design": {
    "width": "md",
    "theme": {
      "background": "#ffffff",
      "foreground": "#111827",
      "primary": "#2563eb",
      "borderRadius": "md"
    },
    "size": {
      "width": {
        "mode": "fixed",
        "value": 600
      },
      "height": {
        "mode": "auto"
      }
    }
  },
  "behavior": {
    "dismissible": true,
    "showCloseButton": true,
    "layer": {
      "mode": "always_on_top"
    },
    "modalLayout": "center",
    "backdrop": true,
    "backdropOpacity": 0.45,
    "closeOnBackdrop": false
  }
};
const guide = { id: 'fixture-guide', versionId: 'guide-v1', kind: 'guide', priority: 10, definition: {
  design: definition.design,
  steps: [
    { id: 'route', pattern: 'anchored_card', content: { heading: 'Starting step', body: 'First' }, behavior: { dismissible: true },
      target: { primarySelector: '#first', fallbackSelectors: [], reliability: 'reliable' },
      advance: { type: 'route', pageRules: [{ id: 'next', kind: 'include', operator: 'equals', value: '/guide-next' }] } },
    { id: 'after', pattern: 'anchored_card', content: { heading: 'Next step', body: 'Second' }, behavior: { dismissible: true },
      target: { primarySelector: '#second', fallbackSelectors: [], reliability: 'reliable' } },
  ],
} };
const agent = { id: 'fixture-geo', versionId: 'geo-v1', configuration: { schemaVersion: 1, enabled: true, showLauncher: true, persistence: 'tab', appearance: {
  name: 'Geo Agent', brandColor: '#2563eb', theme: 'light', launcher: 'icon', launcherLabel: 'Ask Geo', position: 'bottom-right', welcome: 'Hello', placeholder: 'Ask a question', suggestions: [],
} } };
const answer = { schemaVersion: 1, message: 'Fixture reply', messageId: 'fixture-message', conversationId: 'fixture-conversation', citations: [], actions: [] };
let navigationFailure = false, history = 0, screenContexts = 0, conversations = 0, cancelledManifests = 0;
const token = 'fixture.' + Buffer.from(JSON.stringify({ sub: 'fixture', exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url') + '.signature';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  const route = url.searchParams.get('url') ?? '';
  const json = (data, status = 200) => { res.writeHead(status, { 'Content-Type':'application/json', 'Cache-Control':'no-store' }); res.end(JSON.stringify(data)); };
  if (path.startsWith('/dist/')) {
    let bytes; try { bytes = readFileSync(root + path); } catch { res.writeHead(404).end(); return; }
    await sleep(180);
    res.writeHead(200, { 'Content-Type':'text/javascript', 'Content-Encoding':'gzip', 'Cache-Control':'public,max-age=3600' }); res.end(gzipSync(bytes));
  } else if (path.endsWith('/experiences')) {
    res.on('close', () => { if (!res.writableEnded) cancelledManifests++; });
    await sleep(240);
    if (new URL(route).pathname.startsWith('/guide')) return json({ experiences: [guide], checklists: [] });
    if (navigationFailure && route.endsWith('/b')) return json({error:'fixture_transient'}, 503);
    json({ checklists: [], hasChecklists: false, experiences: [{ id:route.endsWith('/spa-delivery') ? 'spa-modal' : 'fixture-modal', versionId:'modal-v1', widgetType:'modal', kind:'widget', priority:0, interruptPolicy:'queue', definition }], ...(!baseline && !route.endsWith('/b') && {geoAgent: agent}) });
  } else if (path.endsWith('/session')) json({ token, verified: false, versionId: 'geo-v1' });
  else if (path.endsWith('/conversations') && req.method === 'POST') { conversations++; json({conversationId:answer.conversationId}); }
  else if (path.endsWith('/conversations/' + answer.conversationId)) {
    if (!url.searchParams.has('screenOnly')) history++;
    if (navigationFailure && route.endsWith('/b')) return json({ error:'geo_agent_ineligible' }, 403);
    json({messages:[{messageId:'stored-turn', question:'Earlier question', answer}]});
  } else if (path.endsWith('/messages')) {
    res.writeHead(200, {'Content-Type':'application/x-ndjson'});
    res.end(JSON.stringify({ type:'complete', result:answer }) + '\n');
  } else if (path.startsWith('/public/') || path.startsWith('/ingest')) json({impressionId:'fixture-impression'});
  else {
    res.writeHead(200, {'Content-Type':'text/html'});
    res.end(`<!doctype html><title>Delivery benchmark</title><h1>Host page</h1><button id="first">First target</button><button id="second">Second target</button>
<script>window.longTasks=[]; try {new PerformanceObserver(entries=>window.longTasks.push(...entries.getEntries().map(task=>task.duration))).observe({type:'longtask',buffered:true})}catch{}</script>
<script async src="/dist/sdk.min.js" data-site-id="fixture" data-endpoint="${base}"></script>`);
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await { chromium, firefox, webkit }[browserName].launch(browserName === 'chromium' ? { executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args:['--no-sandbox'] } : {});
try {
  const samples = [];
  const results = [];
  const transitions = [];
  const spa = [];
  for (let i=0;i<runs;i++) {
    const context=await browser.newContext({viewport:{width:1100,height:800}});
    const page=await context.newPage();
    if (browserName === 'chromium') {
      const cdp=await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', {rate:3});
    }
    for (const temperature of ['cold','warm']) {
      await page.goto(base+'/a', {waitUntil:'commit'});
      const launcher=page.getByRole('button',{name:'Chat with Geo Agent'});
      const visible = async kind => {
        const timestamp = await page.waitForFunction(kind => {
          const host = document.querySelector(kind === 'ordinary' ? '[data-movcues-experience="fixture-modal"]' : '[data-movcues-geo-agent]');
          const element = kind === 'ordinary' ? host : host?.shadowRoot?.querySelector('.launcher');
          if (element?.getClientRects().length && getComputedStyle(element).visibility === 'visible') return performance.now();
          return false;
        }, kind, { timeout: 6000 });
        return timestamp.jsonValue();
      };
      const [ordinary, geo] = await Promise.all([visible('ordinary'), baseline ? null : visible('geo')]);
      let chat=null;
      if (!baseline) {
        await launcher.evaluate(button=>button.click());
        await page.getByRole('textbox',{name:'Your message'}).waitFor({state:'visible'});
        await page.getByText('Connecting…',{exact:true}).waitFor({state:'hidden'});
        chat=await page.evaluate(()=>performance.now());
      }
      const resources=await page.evaluate(()=>({longTasks:window.longTasks, requests:performance.getEntriesByType('resource').map(({name,startTime,responseEnd,transferSize})=>({path:new URL(name).pathname,startTime,responseEnd,transferSize}))}));
      samples.push({temperature,ordinary,geo,chat,...resources});
    }
    if (!baseline && i === 0) {
      const panel=page.getByRole('dialog',{name:'Geo Agent'});
      const composer=panel.getByRole('textbox',{name:'Your message'});
      await composer.fill('Earlier question');
      await composer.press('Enter');
      await panel.getByText('Fixture reply').first().waitFor();
      const before=history;
      await page.evaluate(()=>window.history.pushState({},'', '/c'));
      await page.waitForTimeout(750);
      const extraOnEligible=history-before;
      navigationFailure = true;
      await page.evaluate(()=>window.history.pushState({},'', '/b'));
      await page.waitForTimeout(750);
      const stillMounted=await panel.isVisible();
      navigationFailure = false;
      await page.evaluate(()=>window.history.pushState({},'', '/a'));
      const launcher=page.getByRole('button',{name:'Chat with Geo Agent'});
      if (!(await panel.isVisible())) await launcher.evaluate(button=>button.click());
      await page.waitForTimeout(350);
      results.push({ extraOnEligible, screenContexts, stillMounted, recovered:await panel.getByText('Fixture reply').first().isVisible(), conversations });
    }
    if (measureSpa) {
      await page.evaluate(() => {
        window.spaRouteStart = performance.now();
        window.history.pushState({}, '', '/spa-delivery');
      });
      const shown = await page.waitForFunction(() => {
        if (document.querySelector('[data-movcues-experience="spa-modal"]')?.getClientRects().length) {
          return performance.now() - window.spaRouteStart;
        }
      });
      spa.push(await shown.jsonValue());
    }
    await page.goto(base + '/guide');
    await page.getByText('Starting step', { exact: true }).first().waitFor({ timeout: 5000 });
    await page.evaluate(() => { window.guideRouteStart = performance.now(); window.history.pushState({}, '', '/guide-next'); });
    const result = await page.waitForFunction(() => {
      const widget = document.querySelector('[data-movcues-experience="fixture-guide"]');
      if (widget?.shadowRoot?.textContent.includes('Next step') && widget?.getClientRects().length) return performance.now() - window.guideRouteStart;
    });
    transitions.push(await result.jsonValue());
    await context.close();
  }
  const pct=(values,p)=>{ values=values.filter(x=>x!==null).sort((a,b)=>a-b); return values.length?Math.round(values[Math.ceil(values.length*p)-1]):null;};
  for (const temperature of ['cold','warm']) {
    const set=samples.filter(sample=>sample.temperature===temperature);
    const report=Object.fromEntries(['ordinary','geo','chat'].map(k=>[k,{p50:pct(set.map(s=>s[k]),.5),p95:pct(set.map(s=>s[k]),.95)}]));
    console.log(JSON.stringify({
      temperature, n: set.length, ...report,
      firstWaterfall: set[0].requests.slice(0, 12),
      manifestRequests: set.map(sample => sample.requests.filter(request => request.path.endsWith('/experiences')).length),
      transferredAssetBytes: set.map(sample => sample.requests.filter(request => request.path.startsWith('/dist/')).reduce((total, request) => total + request.transferSize, 0)),
      longTasks: set.flatMap(sample => sample.longTasks).length,
    }));
  }
  console.log(JSON.stringify({ lifecycle: results, cancelledManifests,
    ...(measureSpa && { spaWidget: { p50: pct(spa, .5), p95: pct(spa, .95) } }),
    guideTransition: { p50: pct(transitions, .5), p95: pct(transitions, .95) }, assets:Object.fromEntries(['sdk','sdk-experiences','sdk-geo-agent','sdk-interface'].flatMap(file=>{try {const bytes=readFileSync(`${root}/dist/${file}.min.js`); return [[file,[bytes.length,gzipSync(bytes).length,brotliCompressSync(bytes).length]]];} catch {return [];}})) }));
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
