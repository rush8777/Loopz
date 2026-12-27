// Standalone Chromium regression for the adapter, with actual framework components.
// Uses the dashboard's installed React and optional externally installed Vue (no SDK deps).
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chromium GEO_TEST_VUE_NODE_MODULES=/tmp/fixture/node_modules node tests/browser/geoExecutionInputBrowser.mjs
import { chromium } from "playwright";
import { build } from "esbuild";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const vue = process.env.GEO_TEST_VUE_NODE_MODULES;
const frameworks = ["native", "react", ...(vue ? ["vue"] : [])];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ["--no-sandbox"] });
try {
  for (const framework of frameworks) {
    const page = await browser.newPage();
    await page.setContent('<main id="root"></main>');
    const imports = framework === "react" ? 'import React from "react"; import { createRoot } from "react-dom/client"; import { flushSync } from "react-dom";' :
      framework === "vue" ? 'import { createApp, h, ref, withDirectives, vModelText, vModelCheckbox, vModelSelect } from "vue";' : "";
    const bundled = await build({ stdin: { resolveDir: process.cwd(), contents: `
      import { executeOperation } from "./src/experiences/geoAgent/executionAdapter";
      import { reader } from "./src/experiences/interfaceKnowledge/reader";
      ${imports}
      const attrs = (label, id) => ({ "aria-label": label, "data-testid": id });
      const fields = [["Name", "name", "text"], ["Notes", "notes", "textarea"], ["Quantity", "quantity", "number"], ["Colour", "colour", "select"], ["Include details", "details", "checkbox"]];
      const state = {name:"", notes:"", quantity:"", colour:"a", details:false};
      window.fixtureState = () => ({...state});
      const root = document.querySelector("#root");
      root.addEventListener("submit", event => { event.preventDefault(); window.submitted = true; });
      ${framework === "native" ? `
        root.innerHTML = '<form>' + fields.map(([label,id,type]) => type === "select" ? '<select aria-label="'+label+'" data-testid="'+id+'"><option value="a">A</option><option value="b">B</option></select>' : type === "textarea" ? '<textarea aria-label="'+label+'" data-testid="'+id+'"></textarea>' : '<input aria-label="'+label+'" data-testid="'+id+'" type="'+type+'">').join("") + '</form>';
        root.addEventListener("input", e => { const el=e.target; state[el.dataset.testid] = el.type === "checkbox" ? el.checked : el.value; });
      ` : framework === "react" ? `
        function App() {
          const [values, setValues] = React.useState({...state});
          Object.assign(state, values);
          return React.createElement("form", {}, fields.map(([label, id, type]) => React.createElement(type === "select" ? "select" : type === "textarea" ? "textarea" : "input", {
            key:id, ...attrs(label,id), ...(type !== "select" && type !== "textarea" ? {type} : {}),
            ...(type === "checkbox" ? {checked: values[id]} : {value: values[id]}),
            onChange: e => { const value = type === "checkbox" ? e.target.checked : e.target.value; setValues(old => ({...old,[id]:value})); }
          }, type === "select" ? [React.createElement("option",{key:"a",value:"a"},"A"), React.createElement("option",{key:"b",value:"b"},"B")] : undefined)));
        }
        const app = createRoot(root); flushSync(() => app.render(React.createElement(App)));
      ` : `
        createApp({setup() {
          const values = ref({...state}); window.fixtureState = () => ({...values.value});
          return () => h("form", fields.map(([label,id,type]) => withDirectives(h(type==="select"?"select":type==="textarea"?"textarea":"input",{
            key:id,...attrs(label,id), ...(type !== "select" && type !== "textarea" ? {type} : {}),
            "onUpdate:modelValue": value => { values.value[id] = value; }
          }, type==="select"?[h("option",{value:"a"},"A"),h("option",{value:"b"},"B")]:undefined), [[type==="checkbox"?vModelCheckbox:type==="select"?vModelSelect:vModelText,values.value[id]]])));
        }}).mount(root);
      `}
      window.run = async (id, value, kind) => {
        const [label,,type] = fields.find(field=>field[1]===id);
        const target = {label, role:type==="checkbox"?"checkbox":type==="select"?"combobox":"textbox",selectors:['[data-testid="'+id+'"]']};
        return executeOperation({id:"claim",expiresAt:Date.now()+8000,highlightActionId:"highlight", action:type==="checkbox"||type==="select"?"select":"type", completion:"local_value",target,expected:target,value,valueKind:kind},reader,new AbortController().signal,()=>true);
      };
    ` }, bundle: true, write: false, format: "iife", platform: "browser", define: {"process.env.NODE_ENV": '"production"'}, nodePaths: [resolve("../Loopz-Frontend/node_modules"), ...(vue ? [vue] : [])] });
    await page.addScriptTag({ content: bundled.outputFiles[0].text });
    for (const [id, value, expected, kind] of [
      ["name","Visitor name","Visitor name"], ["notes","Visitor notes","Visitor notes"], ["quantity","42","42"],
      ["colour","b","b"], ["details","true",true,"checkbox_state"], ["details","false",false,"checkbox_state"],
    ]) {
      const result = await page.evaluate(([id,value,kind]) => window.run(id,value,kind), [id,value,kind]);
      assert.equal(result,"local",framework+" "+id);
      const actual = await page.evaluate(id => window.fixtureState()[id], id);
      // Vue's v-model.number automatically converts numeric fields.
      assert.equal(typeof expected === "string" ? String(actual) : actual,expected,framework+" state "+id);
    }
    assert.equal(await page.evaluate(() => !!window.submitted),false);
    console.log(framework + ": 6 verified operations, framework state synchronized, no form submission");
    await page.close();
  }
} finally { await browser.close(); }
