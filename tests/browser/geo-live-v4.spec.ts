import {expect,test} from "@playwright/test";

test("unscanned native HTML: live observations, async reveals, native preparation, no submit",async({page})=>{
  await page.goto("/tests/browser/geo-live-saas.html");
  const result=await page.evaluate(async()=>{
    const {reader}=await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const {executeOperation}=await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const signal=new AbortController().signal;
    const policy={page:location.pathname,revision:crypto.randomUUID(),mode:"live",live:true,elements:[]};
    const capture=()=>reader.capture(policy,signal);
    const initial=capture();
    const rows=[];
    for(const [label,action,value] of [
      ["Search projects","type","Acme"],["Project title","type","Pilot"],["Quantity","type","25"],
      ["Status","select","Active"],["Include archived","select","true"],["More settings","click",undefined],
      ["Notes","type","Draft notes"],["Review","click",undefined],
    ]){
      const current=capture();
      const target=current?.controls?.find((item:any)=>item.label===label);
      if(!target){rows.push({label,outcome:"missing",snapshot:current});continue;}
      const start=performance.now();
      const outcome=await executeOperation({id:crypto.randomUUID(),live:true,target,expected:target,action,value,completion:"local_value",highlightActionId:crypto.randomUUID(),expiresAt:Date.now()+8000},reader,signal,()=>true);
      rows.push({label,outcome,ms:Math.round(performance.now()-start)});
    }
    return {initial,rows,submitted:!!(window as any).submitted};
  });
  expect(result.initial?.complete).toBe(true);
  expect(result.initial?.controls.map((item:any)=>item.label)).not.toContain("Duplicate");
  expect(result.initial?.controls.map((item:any)=>item.label)).not.toContain("Private field");
  expect(result.initial?.controls.find((item:any)=>item.label==="Immediate update").autosave).toBe(true);
  expect(result.initial?.controls.find((item:any)=>item.label==="Save project").submit).toBe(true);
  expect(result.rows.map((row:any)=>row.outcome),JSON.stringify(result.rows)).toEqual(Array(8).fill("local"));
  await expect(page.locator("#project")).toHaveValue("Pilot");
  await expect(page.locator("#quantity")).toHaveValue("25");
  await expect(page.locator("#status")).toHaveValue("a");
  await expect(page.locator("#notify")).toBeChecked();
  await expect(page.locator("#notes")).toHaveValue("Draft notes");
  expect(result.submitted).toBe(false);
  console.info("V4_BROWSER",JSON.stringify(result.rows));
});

test("stale and ambiguous live targets never dispatch",async({page})=>{
  await page.goto("/tests/browser/geo-live-saas.html");
  const result=await page.evaluate(async()=>{
    const {reader}=await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const {executeOperation}=await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const signal=new AbortController().signal;
    const target=reader.capture({page:location.pathname,revision:crypto.randomUUID(),mode:"live",live:true,elements:[]},signal).controls.find((c:any)=>c.label==="Search projects");
    const field=document.querySelector<HTMLInputElement>("#search")!;
    const duplicate=field.cloneNode() as HTMLInputElement;
    duplicate.id="second-search";duplicate.setAttribute("aria-label","Search projects");field.after(duplicate);
    const result=await executeOperation({id:"stale",live:true,target,expected:target,action:"type",value:"Acme",completion:"local_value",expiresAt:Date.now()+8000,highlightActionId:"stale"},reader,signal,()=>true);
    return {result,value:field.value};
  });
  expect(result).toEqual({result:"unknown",value:""});
});
