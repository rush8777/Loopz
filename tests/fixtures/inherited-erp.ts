// Test-only ERP workspace. Each of the twenty routes has exactly fifty controls.
// Stable semantic selectors are shared by the scanner and the browser fixture.
export const erpModules = ["overview", "suppliers", "purchase-orders", "receipts", "products", "inventory", "warehouses", "stock-transfers", "customers", "sales-orders", "shipments", "invoices", "returns", "reports", "projects", "tasks", "employees", "teams", "settings", "audit"] as const;
export const erpOrigin = "https://inherited-erp.example";
export function erpPage(module: typeof erpModules[number]) {
  const title = module.replace(/-/g, " ");
  const links = erpModules.map(name => `<a href="/erp/${name}" data-movcues-target="nav-${name}">${name.replace(/-/g, " ")}</a>`).join(" ");
  const fields = Array.from({length: 12}, (_, i) => `<label>Search ${title} group ${String.fromCharCode(97+i)}<input type="search" data-movcues-target="search-${String.fromCharCode(97+i)}" aria-label="Search ${title} group ${String.fromCharCode(97+i)}"></label>`).join("");
  const tabs = Array.from({length: 8}, (_, i) => `<button role="tab" aria-selected="false" data-movcues-target="tab-${String.fromCharCode(97+i)}">Group ${String.fromCharCode(97+i)}</button>`).join("");
  const choices = Array.from({length: 8}, (_, i) => `<label>Filter ${String.fromCharCode(97+i)}<select data-testid="filter-${String.fromCharCode(97+i)}"><option>All</option><option>Open</option><option>Closed</option></select></label>`).join("");
  return `<!doctype html><html><head><title>${title}</title><style>body{font:16px system-ui;margin:28px}nav,section{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0}label{display:grid;gap:4px}button,input,select{padding:8px}table{width:100%;text-align:left}</style></head><body><h1>${title}</h1><nav>${links}</nav><main><section>${fields}</section><section role="tablist">${tabs}</section><section>${choices}</section><button data-testid="save-record">Save record</button><button data-testid="delete-record">Delete record</button><p aria-live="polite" id="status"></p><table><thead><tr><th>Record</th><th>Status</th></tr></thead><tbody id="results"></tbody></table></main><script>
  const key = "erp-fixture:" + location.pathname;
  const state = JSON.parse(localStorage.getItem(key) || '{"records":["Acme","Northwind","Contoso"],"query":""}');
  function render(){document.querySelector('#results').replaceChildren(...state.records.filter(x=>x.toLowerCase().includes(state.query.toLowerCase())).map(x=>{const tr=document.createElement('tr');const td=document.createElement('td');td.textContent=x;tr.append(td);return tr}));localStorage.setItem(key,JSON.stringify(state))}
  document.querySelectorAll('input').forEach(x=>x.addEventListener('input',()=>{state.query=x.value;render()}));
  document.querySelectorAll('[role=tab]').forEach(x=>x.addEventListener('click',()=>{document.querySelectorAll('[role=tab]').forEach(y=>y.setAttribute('aria-selected',String(x===y)));document.querySelector('#status').textContent=x.textContent}));
  document.querySelectorAll('select').forEach(x=>x.addEventListener('change',()=>{document.querySelector('#status').textContent=x.value}));
  document.querySelector('[data-testid=save-record]').addEventListener('click',()=>{state.records.push('New record');render()});
  document.querySelector('[data-testid=delete-record]').addEventListener('click',()=>{state.records.pop();render()});render();
  </script></body></html>`;
}
