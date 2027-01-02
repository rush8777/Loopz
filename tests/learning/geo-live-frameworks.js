import {createElement as h,useState} from "react";
import {createRoot} from "react-dom/client";
import {createApp,h as vh,ref} from "vue";
const app=document.querySelector("#app");
const react=new URLSearchParams(location.search).get("framework")==="react";
const fields=(factory,title,value,setValue,open,setOpen,choice,setChoice)=>[
  factory("h1",{key:"title"},title),
  factory("form",{key:"form",onSubmit:event=>{event.preventDefault();window.submitted=true;}},[
    factory("label",{key:"name"},"Account name",factory("input",{id:"account",value,...(react?{onChange:event=>setValue(event.target.value)}:{onInput:event=>setValue(event.target.value)})})),
    factory("output",{key:"echo",id:"echo"},value),
    factory("button",{key:"more",type:"button","aria-expanded":String(open),onClick:()=>setOpen(!open)},"More settings"),
    ...(open?[factory("label",{key:"status"},"Account status",factory("select",{id:"state",value:choice,onChange:event=>setChoice(event.target.value)},[
      factory("option",{key:"draft",value:"draft"},"Draft"),factory("option",{key:"active",value:"active"},"Active")]))]:[]),
    factory("output",{key:"status-echo",id:"status-echo"},choice),
    factory("button",{key:"submit",type:"submit"},"Save record"),
  ])
];
// React and Vue use their native controlled/re-rendered DOM rather than
// fixture-specific test hooks or Movcues target markers.
if(react){
  function CRM(){
    const [value,setValue]=useState(""),[open,setOpen]=useState(false),[choice,setChoice]=useState("draft");
    return h("div",null,fields(h,"CRM account draft",value,setValue,open,setOpen,choice,setChoice));
  }
  createRoot(app).render(h(CRM));
}else{
  const v=(tag,props,...children)=>vh(tag,props,children.flat());
  createApp({setup(){
    const value=ref(""),open=ref(false),choice=ref("draft");
    return ()=>v("div",null,fields(v,"ERP supplier draft",value.value,x=>value.value=x,open.value,x=>open.value=x,choice.value,x=>choice.value=x));
  }}).mount(app);
}
