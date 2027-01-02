import {readStrictSemantics,suggestInterfaceLabel,normalizeStaticSemanticLabel} from "../../dom/StrictSemantics";
import {safeTargets} from "./discovery";
import type {LiveControl,ScreenPolicy,ScreenObservation} from "./types";

type Walk=(visit:(node:Element)=>void,signal:AbortSignal)=>boolean;
const roles=new Set(["link","button","textbox","combobox","checkbox","radio","tab","option","heading"]);
const tags=new Set(["a","button","input","textarea","select","div","span","li","h1","h2","h3","h4","h5","h6"]);
const types=new Set(["text","search","number","checkbox","radio","button","submit","reset"]);
const route=/^\/(?:[a-z][a-z-]{0,29}(?:\/[a-z][a-z-]{0,29})*)?$/i;
const privateRoute=/(?:^|[/-])(?:auth|password|token|secret|credential|otp|session|security|billing|payment|logout|delete|remove|destroy|publish|deploy|send|transfer|purchase|checkout|reset|disable|revoke|invite)(?=$|[/-])/i;
function destination(element:Element) {
  if(!(element instanceof HTMLAnchorElement)||element.hasAttribute("download")||element.target&&element.target!=="_self"||document.querySelector("base[target]")&&!element.target) return;
  try {
    const url=new URL(element.href);
    const path=url.pathname.replace(/\/$/,"")||"/";
    return url.origin===location.origin&&!url.search&&!url.hash&&!url.username&&!url.password&&route.test(path)&&!privateRoute.test(path)?path:undefined;
  } catch {return;}
}
function ownerForm(element:Element):HTMLFormElement|null {
  if(element instanceof HTMLInputElement||element instanceof HTMLTextAreaElement||element instanceof HTMLSelectElement||element instanceof HTMLButtonElement) return element.form;
  const form=element.closest("form");
  if(form) return form;
  // Custom/portalled listboxes can be bound to one explicitly associated owner.
  const popup=element.closest('[role="listbox"]');
  if(!popup?.id) return null;
  const owners=Array.from(document.querySelectorAll("[aria-controls]")).filter(item=>item.getAttribute("aria-controls")===popup.id);
  return owners.length===1?owners[0].closest("form"):null;
}
function describe(element:Element,id:string):LiveControl|undefined {
  const label=suggestInterfaceLabel(element);
  if(!label || element.getRootNode()!==document) return;
  const facts=readStrictSemantics(element,new Set([label]),true);
  if(!facts||!roles.has(facts.role)||facts.label!==label) return;
  const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
  if(!rect.width||!rect.height||style.visibility!=="visible"||style.display==="none"||style.opacity==="0") return;
  const form=ownerForm(element);
  const tag=tags.has(element.localName)?element.localName:"other";
  const inputType=element instanceof HTMLInputElement||element instanceof HTMLButtonElement?types.has(element.type)?element.type:"other":undefined;
  const submit=element instanceof HTMLButtonElement&&element.type!=="button"||element instanceof HTMLInputElement&&["submit","reset","image"].includes(element.type);
  const autosave=!!element.closest('[data-autosave],[data-auto-save],[aria-label*="autosave" i],[aria-label*="auto-save" i]') ||
    !!form?.matches('[data-autosave],[data-auto-save],[aria-label*="autosave" i],[aria-label*="auto-save" i]') ||
    /\bauto[- ]?sav/i.test(label);
  const explicitSubmit=form&&Array.from(form.elements).some(control=>control instanceof HTMLButtonElement&&control.type==="submit"||control instanceof HTMLInputElement&&control.type==="submit");
  const kind=form?(explicitSubmit&&!autosave?"draft":"unknown"):"none";
  const parent=element.closest('fieldset,[role="group"],[role="dialog"],dialog,[role="listbox"]');
  const parentLabel=parent&&parent!==element?normalizeStaticSemanticLabel(parent.getAttribute("aria-label")??(parent.localName==="fieldset"?parent.querySelector("legend")?.textContent:undefined)):undefined;
  const to=destination(element);
  const selectors=safeTargets(element,to).slice(0,3);
  const selected=element.getAttribute("aria-selected");
  const options=element instanceof HTMLSelectElement&&!element.multiple?Array.from(element.options).filter(option=>!option.disabled&&!option.closest("optgroup[disabled]")).map(option=>normalizeStaticSemanticLabel(option.label||option.textContent)).filter((x):x is string=>!!x).slice(0,25):undefined;
  return {id,label,role:facts.role,selectors,container:facts.container,...(parentLabel&&{parentLabel}),tag,...(inputType&&{inputType}),
    enabled:!facts.disabled&&!element.closest('[aria-busy="true"]')&&!(element instanceof HTMLInputElement&&element.readOnly)&&!(element instanceof HTMLTextAreaElement&&element.readOnly),
    form:kind,submit,autosave,...(to&&{destination:to}),...(facts.expanded!==undefined&&{expanded:facts.expanded}),
    ...(selected==="true"||selected==="false"?{selected:selected==="true"}:{}),...(options&&{options})};
}
const semanticIdentity=(target:LiveControl)=>JSON.stringify([target.label,target.role,target.container,target.parentLabel,target.tag,target.inputType,target.destination]);
const identity=(target:LiveControl)=>JSON.stringify([semanticIdentity(target),target.selectors,target.form,target.submit,target.autosave]);
export function captureLive(policy:ScreenPolicy,signal:AbortSignal,walk:Walk):ScreenObservation|null {
  const initial=location.pathname;
  const entries:LiveControl[]=[];
  let serial=0;
  const complete=walk(element=>{
    const facts=describe(element,"c"+serial);
    if(facts) {serial++;entries.push(facts);}
  },signal);
  if(signal.aborted||initial!==location.pathname) return null;
  const counts=new Map<string,number>();
  for(const entry of entries) counts.set(semanticIdentity(entry),(counts.get(semanticIdentity(entry))??0)+1);
  // Omit ambiguous targets instead of selecting the first. Preserve headings
  // as potential context, but never dispatch against them.
  const controls:LiveControl[]=[];
  let bytes=0;
  for(const entry of entries.filter(entry=>counts.get(semanticIdentity(entry))===1).slice(0,72)) {
    const control={...entry,id:"c"+controls.length};
    const size=new TextEncoder().encode(JSON.stringify(control)).length;
    if(bytes+size>25_000)continue;
    bytes+=size;controls.push(control);
  }
  return {schemaVersion:1,page:policy.page,revision:policy.revision,capturedAt:Date.now(),elements:[],live:true,complete,controls};
}
export function resolveLive(target:LiveControl,signal:AbortSignal,walk:Walk,requireState=true):Element|null {
  if(signal.aborted) return null;
  const matches:Element[]=[];
  const expected=identity(target);
  let semanticMatches=0;
  const complete=walk(element=>{
    const facts=describe(element,target.id);
    if(facts&&semanticIdentity(facts)===semanticIdentity(target))semanticMatches++;
    if(facts&&facts.enabled&&identity(facts)===expected&&(!requireState||facts.expanded===target.expanded&&facts.selected===target.selected&&JSON.stringify(facts.options)===JSON.stringify(target.options))) matches.push(element);
  },signal);
  return complete&&semanticMatches===1&&matches.length===1?matches[0]:null;
}
