import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { createApp, h } from "vue";

const areas = ["Sales", "Operations", "Inventory", "Logistics", "Finance", "Support"];
const views = ["Overview", "Requests", "Vendors", "Orders", "Shipments", "Reports", "Invoices", "Approvals", "Queues", "Archive"];
const pages = areas.flatMap(area => views.map(view => ({
  name: area + " " + view, path: "/" + area.toLowerCase() + "/" + view.toLowerCase(),
})));
const actions = ["Open filters", "Export report", "Sort records", "Show columns", "View activity", "Review history",
  "Show totals", "View notes", "View alerts", "Open calendar", "Print summary", "Show owners", "View trends",
  "Show details", "Show tasks", "View attachments", "Compare periods", "Show exceptions", "View policies", "Show status"];
const slug = value => value.toLowerCase().replaceAll(" ", "-");
const host = document.querySelector("main");
let unmount;
function render() {
  unmount?.();
  const index = Math.max(0, pages.findIndex(page => page.path === location.pathname));
  const page = pages[index];
  const next = pages[(index + 1) % pages.length];
  host.innerHTML = `<nav aria-label="Workspace"><a href="${next.path}">Next workspace</a>
    <a href="/sales/overview">Home</a></nav><article><h1>${page.name}</h1>
    <form aria-label="Search"><label for="filter">Search records</label><input id="filter" type="search" value="private-value">
    <label for="status">Status</label><select id="status"><option>All</option><option>Open</option></select></form>
    <section></section><output aria-live="polite"></output>
    <button id="review" aria-controls="details">Review request</button>
    <dialog id="details" aria-label="Request details"><form aria-label="Request">
      <label for="vendor">Vendor</label><input id="vendor"><button type="button" id="next-step">Next step</button>
      <div hidden id="summary"><label for="quantity">Quantity</label><input id="quantity" type="number"></div></form>
      <button id="dismiss">Dismiss</button></dialog>
    <div data-private><button id="private">Private customer details</button></div></article>`;
  const section = host.querySelector("section");
  const button = (factory, action) => factory("button", { key: action, id: slug(action), type: "button" }, action);
  if (index % 3 === 0) {
    section.innerHTML = actions.map(action => `<button id="${slug(action)}">${action}</button>`).join("");
  } else if (index % 3 === 1) {
    const react = createRoot(section);
    react.render(actions.map(action => button(createElement, action)));
    unmount = () => react.unmount();
  } else {
    const vue = createApp({ render: () => actions.map(action => button(h, action)) });
    vue.mount(section);
    unmount = () => vue.unmount();
  }
  host.querySelector("a").onclick = event => {
    if (index % 2 === 0) return;
    event.preventDefault();
    history.pushState({}, "", next.path);
    render();
  };
  section.onclick = event => {
    if (event.target.matches("button")) host.querySelector("output").textContent = event.target.textContent;
  };
  host.querySelector("#review").onclick = () => host.querySelector("dialog").showModal();
  host.querySelector("#dismiss").onclick = () => host.querySelector("dialog").close();
  host.querySelector("#next-step").onclick = () => { host.querySelector("#summary").hidden = false; };
}
window.addEventListener("popstate", render);
render();
