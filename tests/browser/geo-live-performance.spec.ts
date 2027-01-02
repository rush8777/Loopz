import {expect,test} from "@playwright/test";

for(const pageCount of [10,50,105])test("live observation scale: "+pageCount+" pages",async({page})=>{
  test.setTimeout(120000);
  await page.goto("/tests/browser/geo-live-saas.html");
  const result=await page.evaluate(async(pageCount)=>{
    const {reader}=await import("/src/experiences/interfaceKnowledge/reader.ts" as string);
    const signal=new AbortController().signal,revision=crypto.randomUUID();
    const rows:{phase:string,ms:number,serializeMs:number,bytes:number,complete:boolean,delta:boolean}[]=[];
    const measure=(policy:any,phase:string)=>{
      const start=performance.now(),snapshot=reader.capture(policy,signal),ms=performance.now()-start;
      const serializeStart=performance.now(),json=JSON.stringify(snapshot),bytes=new TextEncoder().encode(json).length,serializeMs=performance.now()-serializeStart;
      rows.push({phase,ms,serializeMs,bytes,complete:!!snapshot?.complete,delta:!!snapshot?.base});
      return snapshot;
    };
    let mismatches=0;
    for(let i=0;i<pageCount;i++){
      history.replaceState(null,"","/mock-area-"+i);
      document.body.replaceChildren();
      const main=document.createElement("main");
      main.innerHTML="<form>"+Array.from({length:42},(_,j)=>'<label>Draft field '+String.fromCharCode(65+Math.floor(j/26))+String.fromCharCode(65+j%26)+'<input type="text" name="field-'+String.fromCharCode(97+Math.floor(j/26))+String.fromCharCode(97+j%26)+'"></label>').join("")+'<button type="submit">Save record</button></form>'+Array.from({length:800},()=>"<span>Layout</span>").join("");
      document.body.append(main);
      const policy:any={page:location.pathname,revision,mode:"live",live:true,elements:[],liveObservationId:crypto.randomUUID(),focusTerms:["draft","field"]};
      const cold=measure(policy,"cold");
      const current={...policy,liveBase:policy.liveObservationId,liveObservationId:crypto.randomUUID()};
      const warm=measure(current,"warm");
      const field=main.querySelector("input")!;field.disabled=true;
      const changed=measure({...current,liveBase:current.liveObservationId,liveObservationId:crypto.randomUUID()},"changed");
      if(!cold?.complete||!warm?.complete||!changed?.complete||!changed.controls?.some((c:any)=>c.enabled===false))mismatches++;
    }
    const aggregate=(phase:string)=>{
      const values=rows.filter(row=>row.phase===phase);
      const percentile=(key:"ms"|"serializeMs"|"bytes",p:number)=>Number(values.map(row=>row[key]).sort((a,b)=>a-b)[Math.ceil(values.length*p)-1].toFixed(3));
      return {medianMs:percentile("ms",.5),p95Ms:percentile("ms",.95),medianSerializeMs:percentile("serializeMs",.5),medianBytes:percentile("bytes",.5),complete:values.filter(r=>r.complete).length,delta:values.filter(r=>r.delta).length};
    };
    return {pageCount,controls:42*pageCount,mismatches,cold:aggregate("cold"),warm:aggregate("warm"),changed:aggregate("changed")};
  },pageCount);
  console.info("PERF_BROWSER",JSON.stringify(result));
  expect(result.mismatches).toBe(0);
});
