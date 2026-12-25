"use client";
import {useEffect,useRef,useState} from "react";
import initial from "../generated/ledger.json";
import Dashboard from "./dashboard";
import Xray from "./xray";
import {QuickLog,Split} from "./forms";
import Assistant from "./assistant";
import {Icon,api,localDay} from "./ui";

const key="bachat.ledger.v1";
const prefs="bachat.preferences.v1";
const tabs=[["dashboard","Dashboard","डैशबोर्ड","dashboard"],["xray","X-Ray","एक्स-रे","scan"],["split","Split","बाँटें","split"],["assistant","Assistant","सहायक","spark"]];
function route(){
  const id=location.hash.slice(1) || location.pathname.slice(1);
  return tabs.some(tab=>tab[0]===id)?id:"dashboard";
}
function current(){
  const raw=localStorage.getItem(key);
  return raw?JSON.parse(raw):null;
}
async function locked(work){
  return navigator.locks ? navigator.locks.request(key,work) : work();
}
export default function Workspace({mode,openAccess}){
  const [data,setData]=useState(initial);
  const [tab,setTab]=useState("dashboard");
  const [personality,setPersonality]=useState("CFO");
  const [hi,setHi]=useState(false);
  const [contentLanguage,setContentLanguage]=useState(null);
  const [log,setLog]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const active=useRef(true);
  const t=(en,hindi)=>hi?hindi:en;
  useEffect(()=>{
    active.current=true;
    const navigate=()=>setTab(route());
    navigate();window.addEventListener("hashchange",navigate);
    function sync(e){if(e.key===key&&e.newValue)setData(JSON.parse(e.newValue))}
    window.addEventListener("storage",sync);
    async function init(){
      try{
        const pref=JSON.parse(localStorage.getItem(prefs)||"{}");
        setHi(Boolean(pref.hi));setPersonality(pref.personality||"CFO");setContentLanguage(pref.contentLanguage||null);
        const cached=current();
        if(cached)setData(cached);
        await locked(async()=>{
          const existing=current();
          const fresh=existing?{state:existing.state,summary:await api("ledger/summary?day="+localDay(),existing.state)}:await api("ledger/seed?day="+localDay());
          if(active.current){localStorage.setItem(key,JSON.stringify(fresh));setData(fresh)}
        });
      }catch(err){if(active.current)setError(err.message)}finally{if(active.current)setBusy(false)}
    }
    init();return ()=>{active.current=false;window.removeEventListener("hashchange",navigate);window.removeEventListener("storage",sync)};
  },[]);
  useEffect(()=>{document.documentElement.lang=hi?"hi-IN":"en-IN"},[hi]);
  function preference(nextHi,nextPersonality,nextContent=contentLanguage){
    setHi(nextHi);setPersonality(nextPersonality);setContentLanguage(nextContent);
    localStorage.setItem(prefs,JSON.stringify({hi:nextHi,personality:nextPersonality,contentLanguage:nextContent}));
  }
  function assistantAction(action){
    if(action.type==="set_personality"){
      const next=["CFO","Bestie","Roast"].find(value=>value.toLowerCase()===action.personality);
      if(next)preference(hi,next);
    }
    if(action.type==="set_language"){
      if(["en-IN","hi-IN"].includes(action.language))preference(action.language==="hi-IN",personality,null);
      else if(["te-IN","ta-IN","mr-IN","bn-IN"].includes(action.language))preference(hi,personality,action.language);
    }
  }
  async function mutate(update){
    setBusy(true);
    try{await locked(async()=>{
      const state=await update((current()||data).state);
      const summary=await api("ledger/summary?day="+localDay(),state);
      const next={state,summary};
      localStorage.setItem(key,JSON.stringify(next));setData(next);setError("");
    })}finally{setBusy(false)}
  }
  const change=update=>mutate(update).catch(err=>setError(err.message));
  const approve=answer=>mutate(async state=>{
    const {month,limits}=await api("assistant/apply?day="+localDay(),{
      ledger_snapshot:state,action:answer.proposed_action,month:answer.month,expected_limits:answer.expected_limits
    });
    return {...state,budgets:{...state.budgets,[month]:limits}};
  });
  return <><header className="topbar"><div className="top-inner"><a href="#dashboard" className="brand" aria-label="BachatCopilot dashboard"><span className="brandmark"><i/><i/><i/></span>Bachat<span>Copilot</span></a>
    <nav className="app-nav" aria-label={t("Main navigation","मुख्य मेनू")}>{tabs.map(([id,en,hindi,icon])=><a key={id} href={"#"+id} aria-current={tab===id?"page":undefined}><Icon name={icon} size={17}/>{t(en,hindi)}</a>)}</nav>
    <div className="preferences"><button className="mode-pill" onClick={openAccess} aria-label="Switch access mode">{({demo:"Demo",live:"Live",byok:"BYOK"})[mode]}</button><label className="personality"><Icon name="spark" size={15}/><select aria-label={t("Personality","व्यक्तित्व")} value={personality} onChange={e=>preference(hi,e.target.value)}>{["CFO","Bestie","Roast"].map(p=><option key={p}>{p}</option>)}</select></label><button className="lang" aria-label={t("Switch to Hindi","अंग्रेज़ी में बदलें")} onClick={()=>preference(!hi,personality)}><b className={!hi?"selected":""}>EN</b> / <b className={hi?"selected":""}>HI</b></button></div>
    </div></header><main>
    {error&&<div className="error" role="alert">{error}<button aria-label="Dismiss message" onClick={()=>setError("")}>×</button></div>}
    {tab==="dashboard"&&<Dashboard data={data} t={t} hi={hi} busy={busy} change={change} openLog={()=>setLog(true)} reset={()=>change(()=>({entries:[],reviews:{},savings:{}}))}/>}
    <div hidden={tab!=="xray"}><Xray locale={hi?"hi-IN":"en-IN"} target={tab==="xray"?contentLanguage:null} t={t} record={(id,value)=>mutate(st=>({...st,savings:{...st.savings,[id]:value}}))}/></div>
    {tab==="split"&&<Split entries={data.state.entries} t={t}/>}
    {tab==="assistant"&&<Assistant personality={personality} language={hi?"hi-IN":"en-IN"} target={contentLanguage} snapshot={data.state} summary={data.summary} onPersonality={next=>preference(hi,next)} onAction={assistantAction} approve={approve} t={t}/>}
    {log&&<QuickLog hi={hi} t={t} close={()=>setLog(false)} save={row=>mutate(st=>({...st,entries:[...st.entries,row]}))}/>}
    </main></>;
}
