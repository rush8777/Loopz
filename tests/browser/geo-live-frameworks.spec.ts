import {expect,test} from "@playwright/test";
for(const framework of ["react","vue"])test(framework+" controlled draft values and conditional rendering",async({page})=>{
  await page.goto("/tests/learning/geo-live-frameworks.html?framework="+framework);
  await expect(page.getByLabel("Account name")).toBeVisible();
  const result=await page.evaluate(async()=>{
    const {reader}=await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const {executeOperation}=await import("/src/experiences/geoAgent/executionAdapter.ts" as string);
    const signal=new AbortController().signal,policy={page:location.pathname,revision:crypto.randomUUID(),mode:"live",live:true,elements:[]};
    const outcomes=[];
    for(const [label,action,value] of [["Account name","type","Acme"],["More settings","click",undefined],["Account status","select","Active"]]){
      const snapshot=reader.capture(policy,signal),target=snapshot?.controls?.find((item:any)=>item.label===label);
      if(!target){outcomes.push("missing");continue;}
      outcomes.push(await executeOperation({id:crypto.randomUUID(),live:true,target,expected:target,action,value,completion:"local_value",highlightActionId:crypto.randomUUID(),expiresAt:Date.now()+8000},reader,signal,()=>true));
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    return {outcomes,submitted:!!(window as any).submitted};
  });
  expect(result).toEqual({outcomes:["local","local","local"],submitted:false});
  await expect(page.locator("#echo")).toHaveText("Acme");
  await expect(page.locator("#status-echo")).toHaveText("active");
});
