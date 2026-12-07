import { applyThemeStyles } from "../runtime/ThemeStyles";
import { isSourceAuthored } from "./SourceAuthoring";
import type { ChecklistItem, ChecklistProgress, EditorDraft, RuntimeChecklistDefinition } from '../types';
import type { ChecklistView } from '../checklist/ChecklistMarkup';
import { setChecklistProgress } from '../checklist/ChecklistPresentation';
import { ChecklistRenderer } from '../runtime/ChecklistRenderer';
import type { OnsiteCompositionEditor } from './OnsiteCompositionEditor';

interface Options { composer():OnsiteCompositionEditor|null; canEdit():boolean; flush():boolean; changed():void; render():void; error(errors:string[]):void }
const esc=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export class ChecklistEditor {
  private renderer=new ChecklistRenderer();
  private step=document.createElement('div');private task=document.createElement('div');private tools=document.createElement('div');private style=document.createElement('style');
  private view:ChecklistView='expanded';private preview=false;private completed=new Set<string>();private sample=new Map<string,'completed'|'available'|'locked'>();
  constructor(private root:ShadowRoot,private definition:RuntimeChecklistDefinition,private references:NonNullable<EditorDraft['references']>,private options:Options){
    this.step.dataset.checklistInspector='';this.step.innerHTML='<label>View width<input type="number" data-checklist-view-width min="120" max="720"></label><small>Width for the selected visual state. It automatically fits small screens.</small><label>Checklist title<input data-checklist-title maxlength="160"></label><label>Description<textarea data-checklist-description rows="3" maxlength="2000"></textarea></label><label>Position<select data-checklist-position><option value="bottom-right">Bottom right</option><option value="bottom-left">Bottom left</option></select></label><label>Task order<select data-checklist-order><option value="any">Any order</option><option value="sequential">In order</option></select></label><small>In order unlocks each task after the previous task is completed.</small><label>Start as<select data-checklist-initial><option value="expanded">Expanded</option><option value="collapsed">Collapsed</option></select></label><label class="check"><input type="checkbox" data-checklist-dismissible> Allow dismissal</label><label class="check"><input type="checkbox" data-checklist-remaining> Show remaining count</label><label>Completion title<input data-checklist-completion-title maxlength="160"></label><label>Completion message<textarea data-checklist-completion-description rows="3" maxlength="2000"></textarea></label><label>Done button<input data-checklist-ack maxlength="80"></label><button type="button" class="secondary-button" data-checklist-add>Add task</button>';
    this.task.dataset.block='checklist_task,checklist_text,checklist_control,checklist_progress';this.task.innerHTML='<div data-checklist-task-fields><label>Task title<input data-checklist-task-title maxlength="200"></label><label>Description<textarea data-checklist-task-description rows="3" maxlength="1000"></textarea></label><label>Action<select data-checklist-action><option value="none">No action</option><option value="launch_guide">Launch Guide</option><option value="navigate">Go to a page</option><option value="open_url">Open external URL</option></select></label><label data-checklist-guide-field>Guide<select data-checklist-action-guide></select></label><label data-checklist-url-field>Page URL<input data-checklist-url type="url" maxlength="2000" placeholder="/getting-started"></label><label>Complete when<select data-checklist-condition><option value="item_clicked">Task clicked</option><option value="segment">Matches saved Segment</option><option value="guide_completed">Guide completed</option></select></label><label data-checklist-segment-field>Segment<select data-checklist-segment></select></label><label data-checklist-completion-guide-field>Guide<select data-checklist-completion-guide></select></label><small data-checklist-action-note></small><label>Sample status<select data-checklist-sample><option value="available">Available</option><option value="completed">Completed</option><option value="locked">Locked</option></select></label><label>Status icon<select data-checklist-indicator><option value="check">Check</option><option value="star">Star</option><option value="rocket">Rocket</option><option value="heart">Heart</option><option value="info">Info</option><option value="warning">Warning</option><option value="sparkles">Sparkles</option><option value="arrow">Arrow</option></select></label><div class="history-row"><button type="button" class="secondary-button compact" data-checklist-task-move="-1">Move earlier</button><button type="button" class="secondary-button compact" data-checklist-task-move="1">Move later</button></div></div><label data-checklist-launcher-field>Launcher label<input data-checklist-launcher-label maxlength="200"></label><label>Font size<input type="number" data-checklist-font min="10" max="48"></label><label>Color<input type="color" data-checklist-color></label>';
    this.tools.dataset.checklistTools='';this.tools.innerHTML='<select aria-label="Checklist visual state" data-checklist-view><option value="expanded">Expanded</option><option value="launcher">Collapsed</option><option value="completion">Completed</option></select><button type="button" class="secondary-button compact" data-checklist-add aria-label="Add Checklist task">＋ Task</button><button type="button" class="secondary-button compact" data-checklist-reset>Reset simulation</button><span data-checklist-preview-note hidden>Simulated progress</span>';
    this.root.querySelector('[data-inspector=step]')?.append(this.step);this.root.querySelector('[data-inspector=block]')?.append(this.task);(this.root.querySelector('[data-checklist-settings]') ?? this.root.querySelector('[data-editor-toolbar]'))?.append(this.tools);
    const guideOptions='<option value="">Select Guide</option>'+references.guides.map(g=>`<option value="${esc(g.id)}">${esc(g.name)}${g.status==='published'?'':' (not published)'}</option>`).join('');this.task.querySelectorAll<HTMLSelectElement>('[data-checklist-action-guide],[data-checklist-completion-guide]').forEach(select=>select.innerHTML=guideOptions);
    this.task.querySelector<HTMLSelectElement>('[data-checklist-segment]')!.innerHTML='<option value="">Select Segment</option>'+references.segments.map(segment=>`<option value="${esc(segment.id)}">${esc(segment.name)}</option>`).join('');
    this.style.textContent='[data-checklist-inspector],[data-block^=checklist_task]{display:grid;gap:8px}[data-checklist-inspector] small,[data-checklist-action-note]{font-size:11px;color:#64748b}[data-checklist-inspector] textarea,[data-block^=checklist_task] textarea{width:100%;min-width:0;box-sizing:border-box;border:1px solid #d7dce3;border-radius:6px;font:12px ui-sans-serif,system-ui;padding:7px}[data-checklist-tools]{display:flex;flex-wrap:wrap;align-items:center;gap:4px;min-width:0;max-width:100%;padding:0 6px 6px}[data-checklist-tools] select{width:auto;max-width:100%;font-size:11px}[data-checklist-tools] span{font-size:10px;color:#64748b}[data-checklist-task-fields]{display:grid;gap:8px}';this.root.append(this.style);
    root.addEventListener('change',this.onChange);root.addEventListener('click',this.onClick);
  }
  sync():void {
    const source = isSourceAuthored(this.definition.builder);
    this.root.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('[data-checklist-add],[data-checklist-task-move],[data-checklist-view-width],[data-checklist-indicator],[data-checklist-launcher-label]').forEach(control => { control.disabled = source; control.title = source ? 'Protected source task structure is preserved. Use the element inspector for visual styles.' : ''; });

    const c=this.options.composer(),task=c?.getSelectedTask(),block=c?.getSelectedBlock();this.task.querySelector<HTMLElement>('[data-checklist-task-fields]')!.hidden=!task;
    this.value('[data-checklist-view]',this.view);this.root.querySelector<HTMLElement>('[data-checklist-preview-note]')!.hidden=!this.preview;
    this.root.querySelectorAll<HTMLButtonElement>('[data-checklist-add]').forEach(button=>{button.disabled=!this.options.canEdit()||this.definition.items.length>=20;});
    const d=this.definition;this.value('[data-checklist-view-width]',String(c?.getDocument().root.children?.find(cell=>cell.checklistRole===this.view)?.checklistWidth??(this.view==='launcher'?220:360)));this.value('[data-checklist-title]',d.title);this.value('[data-checklist-description]',d.description??'');this.value('[data-checklist-position]',d.behavior.position);this.value('[data-checklist-order]',d.behavior.order);this.value('[data-checklist-initial]',d.behavior.initialState);this.check('[data-checklist-dismissible]',d.behavior.dismissible);this.check('[data-checklist-remaining]',d.behavior.showRemainingCount);this.value('[data-checklist-completion-title]',d.completionMessage.title);this.value('[data-checklist-completion-description]',d.completionMessage.description??'');this.value('[data-checklist-ack]',d.completionMessage.acknowledgeLabel);
    if(task){this.value('[data-checklist-task-title]',task.title);this.value('[data-checklist-task-description]',task.description??'');this.value('[data-checklist-action]',task.action.type);this.value('[data-checklist-action-guide]',task.action.type==='launch_guide'?task.action.experienceId:'');this.value('[data-checklist-url]','url'in task.action?task.action.url:'');this.value('[data-checklist-condition]',task.completion.type);this.value('[data-checklist-segment]',task.completion.type==='segment'?task.completion.segmentId:'');this.value('[data-checklist-completion-guide]',task.completion.type==='guide_completed'?task.completion.experienceId:'');this.value('[data-checklist-sample]',this.sample.get(task.id)??'available');this.hide('[data-checklist-guide-field]',task.action.type!=='launch_guide');this.hide('[data-checklist-url-field]',!['navigate','open_url'].includes(task.action.type));this.hide('[data-checklist-segment-field]',task.completion.type!=='segment');this.hide('[data-checklist-completion-guide-field]',task.completion.type!=='guide_completed');const note=this.task.querySelector<HTMLElement>('[data-checklist-action-note]')!;note.textContent=task.action.type==='launch_guide'&&this.references.guides.find(g=>g.id===('experienceId'in task.action?task.action.experienceId:''))?.status!=='published'?'Publish the selected Guide before publishing this Checklist.':'Completion is verified by the server. Sample status changes only this editor.';}
    this.hide('[data-checklist-launcher-field]',block?.type!=='checklist_text'||block.role!=='launcher-label');
    if(block?.type.startsWith('checklist_')){const visual=block as {fontSize:number;color?:string};this.value('[data-checklist-font]',String(visual.fontSize));this.value('[data-checklist-color]',visual.color??'#111827');if(block.type==='checklist_task')this.value('[data-checklist-indicator]',block.indicator);if(block.type==='checklist_text'&&block.role==='launcher-label')this.value('[data-checklist-launcher-label]',block.text??d.title);}
  }
  render(id:string,versionId:string,preview:boolean):boolean {
    this.preview=preview;const completed=this.view==='completion'?this.definition.items.map(item=>item.id):this.definition.items.filter(item=>this.completed.has(item.id)).map(item=>item.id);const ids=new Set(completed);let unlocked=true;
    const progress:ChecklistProgress={stateId:'editor-only',collapsed:this.view==='launcher',dismissed:false,complete:this.view==='completion',completionAcknowledged:false,completedItemIds:completed,items:this.definition.items.map(item=>{const state=ids.has(item.id)?'completed':this.definition.behavior.order==='sequential'&&!unlocked?'locked':'available';if(!ids.has(item.id))unlocked=false;return{id:item.id,state};})};
    const mounted=this.renderer.render({id,versionId,kind:'checklist',priority:0,definition:this.definition,progress},{onOpen:()=>this.transition('expanded'),onCollapse:()=>this.transition('launcher'),onDismiss:()=>this.renderer.destroy(),onAcknowledge:()=>this.renderer.destroy(),onItemClick:itemId=>{this.completed.add(itemId);if(this.definition.items.every(item=>this.completed.has(item.id)))this.view='completion';this.options.render();}});
    const host=this.host(id);if(host&&document.body&&!document.body.contains(host))document.body.append(host);
    const surface=host?.shadowRoot?.querySelector<HTMLElement>('.surface'),style=host?.shadowRoot?.querySelector('style');if(surface)surface.dataset.movcuesBuilderSurface='';if(style)(style as HTMLElement).dataset.movcuesBuilderStyle='';
    this.sync();return mounted;
  }
  applyDesign(id:string):void {
    const host = this.host(id);
    if (host) paintChecklistAuthoringView(host, this.definition, this.view, this.sample);
    this.options.composer()?.setChecklistView(this.view);
  }
  private host(id:string):HTMLElement|null{return Array.from(document.querySelectorAll<HTMLElement>('[data-movcues-checklist]')).find(host=>host.dataset.movcuesChecklist===id)??null;}
  private transition(view:ChecklistView):void{this.view=view;this.options.render();}
  getView():ChecklistView{return this.view;}
  setDefinition(value:RuntimeChecklistDefinition):void{this.definition=value;}
  private onChange=(event:Event):void=>{
    const input=event.target as HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement;if(!input.matches('[data-checklist-view]')&&!this.options.canEdit())return;
    if(input.matches('[data-checklist-view]')){if(this.options.flush()){this.view=input.value as ChecklistView;this.options.render();}return;}
    const c=this.options.composer();if(!c)return;const item=c.getSelectedTask();
    if(input.matches('[data-checklist-sample]')&&item){this.sample.set(item.id,input.value as 'available'|'locked'|'completed');this.options.composer()?.refreshChecklist();return;}
    if(input.matches('[data-checklist-view-width]')){c.updateChecklistViewWidth(Number(input.value));return;}
    if(input.matches('[data-checklist-font]')){c.updateBlock({fontSize:Number(input.value)});return;}if(input.matches('[data-checklist-color]')){c.updateBlock({color:input.value});return;}if(input.matches('[data-checklist-indicator]')){c.updateBlock({indicator:input.value as 'check'});return;}if(input.matches('[data-checklist-launcher-label]')){c.updateBlock({text:input.value});return;}
    if(this.step.contains(input)){c.updateChecklist(next=>{if(input.matches('[data-checklist-title]'))next.title=input.value;if(input.matches('[data-checklist-description]'))next.description=input.value;if(input.matches('[data-checklist-completion-title]'))next.completionMessage.title=input.value;if(input.matches('[data-checklist-completion-description]'))next.completionMessage.description=input.value;if(input.matches('[data-checklist-ack]'))next.completionMessage.acknowledgeLabel=input.value;if(input.matches('[data-checklist-position]'))next.behavior.position=input.value as 'bottom-right';if(input.matches('[data-checklist-order]'))next.behavior.order=input.value as 'any';if(input.matches('[data-checklist-initial]'))next.behavior.initialState=input.value as 'expanded';if(input.matches('[data-checklist-dismissible]'))next.behavior.dismissible=(input as HTMLInputElement).checked;if(input.matches('[data-checklist-remaining]'))next.behavior.showRemainingCount=(input as HTMLInputElement).checked;});return;}
    if(!item||!this.task.contains(input))return;
    const next=structuredClone(item);if(input.matches('[data-checklist-task-title]'))next.title=input.value;if(input.matches('[data-checklist-task-description]'))next.description=input.value;
    if(input.matches('[data-checklist-action]'))next.action=input.value==='none'?{type:'none'}:input.value==='launch_guide'?{type:'launch_guide',experienceId:this.references.guides[0]?.id??''}:{type:input.value as 'navigate'|'open_url',url:input.value==='navigate'?'/':location.origin};
    if(input.matches('[data-checklist-action-guide]'))next.action={type:'launch_guide',experienceId:input.value};if(input.matches('[data-checklist-url]')&&'url'in next.action)next.action.url=input.value;
    if(input.matches('[data-checklist-condition]'))next.completion=input.value==='item_clicked'?{type:'item_clicked'}:input.value==='segment'?{type:'segment',segmentId:this.references.segments[0]?.id??''}:{type:'guide_completed',experienceId:this.references.guides[0]?.id??''};
    if(input.matches('[data-checklist-segment]'))next.completion={type:'segment',segmentId:input.value};if(input.matches('[data-checklist-completion-guide]'))next.completion={type:'guide_completed',experienceId:input.value};
    if((next.action.type==='launch_guide'&&!next.action.experienceId)||(next.completion.type==='segment'&&!next.completion.segmentId)||(next.completion.type==='guide_completed'&&!next.completion.experienceId)){this.options.error(['Select a Guide or Segment from this site.']);return;}
    c.updateChecklist(value=>{value.items=value.items.map(task=>task.id===next.id?next:task);});this.sync();
  };
  private onClick=(event:Event):void=>{const button=(event.target as Element)?.closest?.('button');if(!button)return;if(button.matches('[data-checklist-reset]')){this.completed.clear();this.sample.clear();this.view='expanded';this.options.render();return;}if(!this.options.canEdit())return;if(button.matches('[data-checklist-add]')){this.view='expanded';const c=this.options.composer();if(c?.insertTask())this.sync();}if(button.matches('[data-checklist-task-move]'))this.options.composer()?.move(Number((button as HTMLElement).dataset.checklistTaskMove) as -1|1);};
  private value(selector:string,value:string):void{const input=this.root.querySelector<HTMLInputElement>(selector);if(input&&this.root.activeElement!==input)input.value=value;}
  private check(selector:string,value:boolean):void{const input=this.root.querySelector<HTMLInputElement>(selector);if(input)input.checked=value;}
  private hide(selector:string,value:boolean):void{const element=this.task.querySelector<HTMLElement>(selector);if(element)element.hidden=value;}
  destroyView():void{this.renderer.destroy();}
  destroy():void{this.renderer.destroy();this.root.removeEventListener('change',this.onChange);this.root.removeEventListener('click',this.onClick);this.step.remove();this.task.remove();this.tools.remove();this.style.remove();}
}


export function paintChecklistAuthoringView(
  host: HTMLElement, definition: RuntimeChecklistDefinition, view: ChecklistView,
  sample: ReadonlyMap<string, "completed" | "available" | "locked"> = new Map(),
): void {
  const root = host.shadowRoot;
  if (!root) return;
  host.style.left = definition.behavior.position === "bottom-left" ? "16px" : "auto";
  host.style.right = definition.behavior.position === "bottom-right" ? "16px" : "auto";
  root.querySelectorAll<HTMLElement>("[data-movcues-checklist-view]").forEach(node => {
    node.classList.toggle("is-active", node.dataset.movcuesChecklistView === view);
  });
  let available = true;
  root.querySelectorAll<HTMLElement>("[data-movcues-checklist-item-id]").forEach(node => {
    node.dataset.state = sample.get(node.dataset.movcuesChecklistItemId!) ??
      (definition.behavior.order === "sequential" && !available ? "locked" : "available");
    if (node.dataset.state !== "completed") available = false;
  });
  const checklist = root.querySelector<HTMLElement>('[data-movcues-checklist-role="root"]');
  if (checklist) {
    if (definition.design) applyThemeStyles(checklist, definition.design, true);
    setChecklistProgress(checklist, definition.items.filter(item => sample.get(item.id) === "completed").length, definition.items.length);
  }
  root.querySelectorAll<HTMLElement>("[data-movcues-checklist-role=dismiss]").forEach(node => { node.hidden = !definition.behavior.dismissible; });
  const count = root.querySelector<HTMLElement>("[data-movcues-checklist-role=remaining-count]");
  if (count) count.textContent = definition.behavior.showRemainingCount ? String(definition.items.length) : "";
}
