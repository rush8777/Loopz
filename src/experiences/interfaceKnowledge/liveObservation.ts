import {readStrictSemantics,suggestInterfaceLabel,normalizeStaticSemanticLabel} from "../../dom/StrictSemantics";
import {safeTargets} from "./discovery";
import type {LiveControl,ScreenPolicy,ScreenObservation} from "./types";

type Walk=(visit:(node:Element)=>void,signal:AbortSignal)=>boolean;
const roles=new Set(["link","button","textbox","combobox","checkbox","radio","tab","option","heading"]);
const tags=new Set(["a","button","input","textarea","select","div","span","li","h1","h2","h3","h4","h5","h6"]);
const types=new Set(["text","search","number","checkbox","radio","button","submit","reset"]);
const route=/^\/(?:[a-z0-9_][a-z0-9_-]{0,79}(?:\/[a-z0-9_][a-z0-9_-]{0,79})*)?$/i;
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
function describe(element:Element,id:string,label=suggestInterfaceLabel(element)):LiveControl|undefined {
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
// Task-ticket-scoped, short-lived observation cache. Never used by the
// execution resolver, which still reads the live DOM before every dispatch.
type CachedObservation={snapshot:ScreenObservation & {controls:LiveControl[]}; ticket:string; key:string; at:number};
let previous:CachedObservation|undefined, observer:MutationObserver|undefined, dirty=true, cleanup:ReturnType<typeof setTimeout>|undefined;
const invalidate=()=>{dirty=true;};
function stopObserving(){
  observer?.disconnect();observer=undefined;previous=undefined;dirty=true;
  for(const event of ["resize","scroll","input","change","focusin","focusout","transitionend","animationend","load"]) window.removeEventListener(event,invalidate,true);
}
function monitor(){
  if(!observer){
    observer=new MutationObserver(invalidate);
    observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true});
    for(const event of ["resize","scroll","input","change","focusin","focusout","transitionend","animationend","load"]) window.addEventListener(event,invalidate,true);
  }
  clearTimeout(cleanup);cleanup=setTimeout(stopObserving,5000);
  if(observer.takeRecords().length)dirty=true;
}
function rank(entry:LiveControl,terms:string[]){
  const text=[entry.label,entry.parentLabel,entry.destination].join(" ").toLowerCase();
  return terms.reduce((score,term)=>score+(text.includes(term)?4:0),0)+(entry.container==="form"?2:0)+(entry.role==="link"?1:0);
}
export function captureLive(policy:ScreenPolicy,signal:AbortSignal,walk:Walk):ScreenObservation|null {
  const initial=location.pathname;
  const terms=(policy.focusTerms??[]).slice(0,16).map(term=>term.toLowerCase());
  const key=JSON.stringify([location.href,policy.page,policy.revision,terms,innerWidth,innerHeight]);
  const base=previous&&previous.key===key&&previous.ticket===policy.liveBase?previous:undefined;
  if(policy.liveObservationId)monitor();
  else stopObserving();
  let snapshot:CachedObservation["snapshot"];
  if(base&&!dirty&&base.snapshot.complete&&performance.now()-base.at<500&&!document.getAnimations?.().some(animation=>animation.playState==="running")){
    snapshot={...base.snapshot,capturedAt:Date.now()};
  }else{
    const entries:LiveControl[]=[];
    const complete=walk(element=>{
      const facts=describe(element,"c"+entries.length);
      if(facts)entries.push(facts);
    },signal);
    if(signal.aborted||initial!==location.pathname)return null;
    const counts=new Map<string,number>();
    for(const entry of entries) counts.set(semanticIdentity(entry),(counts.get(semanticIdentity(entry))??0)+1);
    const eligible=entries.filter(entry=>counts.get(semanticIdentity(entry))===1);
    if(terms.length)eligible.sort((a,b)=>rank(b,terms)-rank(a,terms));
    const controls:LiveControl[]=[];
    let bytes=0;
    const encoder=new TextEncoder();
    for(const entry of eligible.slice(0,72)) {
      const control={...entry,id:"c"+controls.length};
      const size=encoder.encode(JSON.stringify(control)).length;
      if(bytes+size>25_000)continue;
      bytes+=size;controls.push(control);
    }
    snapshot={schemaVersion:1,page:policy.page,revision:policy.revision,capturedAt:Date.now(),elements:[],live:true,complete,controls};
    dirty=!!observer?.takeRecords().length;
  }
  if(signal.aborted||initial!==location.pathname)return null;
  if(policy.liveObservationId){
    previous={snapshot,ticket:policy.liveObservationId,key,at:base?.snapshot.controls===snapshot.controls?base.at:performance.now()};
    if(base?.snapshot.complete&&snapshot.complete){
      const old=new Map(base.snapshot.controls.map(control=>[control.id,JSON.stringify(control)]));
      const ids=new Set(snapshot.controls.map(control=>control.id));
      const changed=snapshot.controls.filter(control=>old.get(control.id)!==JSON.stringify(control));
      const removed=base.snapshot.controls.filter(control=>!ids.has(control.id)).map(control=>control.id);
      // A full snapshot is smaller when a large part of the interface changes.
      const delta={...snapshot,base:base.ticket,removed,controls:changed};
      if(JSON.stringify(delta).length<JSON.stringify(snapshot).length)return delta;
    }
  }
  return snapshot;
}
export function resolveLive(target:LiveControl,signal:AbortSignal,walk:Walk,requireState=true):Element|null {
  if(signal.aborted) return null;
  const matches:Element[]=[];
  const expected=identity(target);
  let semanticMatches=0;
  const complete=walk(element=>{
    const label=suggestInterfaceLabel(element);
    if(label!==target.label)return;
    const facts=describe(element,target.id,label);
    if(facts&&semanticIdentity(facts)===semanticIdentity(target))semanticMatches++;
    if(facts&&facts.enabled&&identity(facts)===expected&&(!requireState||facts.expanded===target.expanded&&facts.selected===target.selected&&JSON.stringify(facts.options)===JSON.stringify(target.options))) matches.push(element);
  },signal);
  return complete&&semanticMatches===1&&matches.length===1?matches[0]:null;
}
