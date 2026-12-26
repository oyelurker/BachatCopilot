"use client";
import {useEffect,useMemo,useState} from "react";
import Home,{Activity,Budgets} from "./dashboard";
import BudgetSetup from "./budget-setup";
import BudgetReview from "./budget-review";
import Xray from "./xray";
import {ExpenseDetail,QuickLog,Split} from "./forms";
import Assistant from "./assistant";
import WorkspacePanel from "./workspace-panel";
import OverviewRecords from "./overview-records";
import {initialOverview} from "./overview-data";
import {Icon,api,categories,hiCategories,localDay,money} from "./ui";
import ToolsLauncher from "../components/ui/tools-launcher";

const legacyKey="bachat.ledger.v1";
const personalKey="bachat.ledger.personal.v2";
const demoKey="bachat.ledger.demo.v2";
const demoViewKey="bachat.demo.personal.v1";
const prefs="bachat.preferences.v1";
const tabs=[["dashboard","Overview","अवलोकन","home"],["activity","Transactions","लेनदेन","adjust"],["budgets","Budgets","बजट","wallet"]];
const tools=[
  {id:"bills",icon:"calendar",label:["Bills","बिल"],description:["Manage upcoming bills","आने वाले बिल प्रबंधित करें"]},
  {id:"split",icon:"split",label:["Split a bill","बिल बाँटें"],description:["Calculate and share UPI payments","UPI हिस्से निकालें और साझा करें"]},
  {id:"xray",icon:"scan",label:["Bill Check","बिल जाँच"],description:["Review a quote before paying","भुगतान से पहले अनुमान जाँचें"]},
  {id:"assistant",icon:"spark",label:["Voiced Assistant","आवाज़ वाला सहायक"],description:["Ask about your money or hear a briefing","अपने पैसों के बारे में पूछें या सार सुनें"]},
];
function route(){
  const id=location.hash.slice(1) || location.pathname.slice(1);
  return id==="briefing" || id==="xray-replay" || id==="tools" || tabs.some(tab=>tab[0]===id) || tools.some(tool=>tool.id===id)?id:"dashboard";
}
function current(key){
  const raw=localStorage.getItem(key);
  return raw?JSON.parse(raw):null;
}
async function locked(key,work){
  return navigator.locks ? navigator.locks.request(key,work) : work();
}
function personalLedger(state) {
  return {
    entries: (state?.entries || []).filter(row => !/^sample-\d+$/.test(row.id)),
    savings: state?.savings || {},
    reviews: {},
    budgets: state?.budgets || {},
  };
}

function monthlyState(state,month) {
  const previous = Object.keys(state.budgets || {}).filter(key => key <= month).sort().at(-1);
  if (!previous || previous === month) return state;
  return {...state,budgets:{...state.budgets,[month]:state.budgets[previous]}};
}

function summaryState(state,month,sample) {
  if (sample || state.budgets?.[month]) return state;
  const limits = Object.fromEntries(categories.map(category => [category,0]));
  return {...state,budgets:{...state.budgets,[month]:limits}};
}

export default function Workspace({mode,openAccess}) {
  const [sample,setSample] = useState(null);
  const [startBudget,setStartBudget] = useState(false);
  useEffect(() => setSample(mode === "demo" && sessionStorage.getItem(demoViewKey) !== "personal"), [mode]);
  function switchView(nextSample) {
    sessionStorage.setItem(demoViewKey,nextSample ? "sample" : "personal");
    window.location.hash = "dashboard";
    setStartBudget(!nextSample);
    setSample(nextSample);
  }
  if (sample === null) return null;
  return <LedgerWorkspace key={sample ? demoKey : personalKey} sample={sample} mode={mode} openAccess={openAccess} switchView={switchView} startBudget={startBudget}/>;
}

function LedgerWorkspace({sample,mode,openAccess,switchView,startBudget}) {
  const key = sample ? demoKey : personalKey;
  const [data,setData]=useState(null);
  const [tab,setTab]=useState("dashboard");
  const [personality,setPersonality]=useState("CFO");
  const [hi,setHi]=useState(false);
  const [contentLanguage,setContentLanguage]=useState(null);
  const [log,setLog]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [budget,setBudget]=useState(null);
  const [panel,setPanel]=useState(null);
  const [retry,setRetry]=useState(0);
  const ledger=data?.state;
  const month=data?.summary.month;
  const assistantSnapshot=useMemo(()=>ledger ? summaryState(ledger,month,sample) : null,[ledger,month,sample]);
  const t=(en,hindi)=>hi?hindi:en;
  useEffect(()=>{
    let canceled=false;
    function navigate(event) {
      const next=route();
      if (next==="briefing" || next==="xray-replay" || next==="tools" || tools.some(tool=>tool.id===next)) {
        setPanel({kind:next==="briefing"?"assistant":next==="xray-replay"?"xray":next,autoBrief:next==="briefing",replay:next==="xray-replay",routeLink:true});
        return;
      }
      setPanel(null);
      setTab(next);
      if(event) window.scrollTo(0,0);
    }
    navigate();
    window.addEventListener("hashchange",navigate);
    function sync(e){if(e.key===key&&e.newValue)setData(JSON.parse(e.newValue))}
    window.addEventListener("storage",sync);
    async function init(){
      try{
        const pref=JSON.parse(localStorage.getItem(prefs)||"{}");
        setHi(Boolean(pref.hi));setPersonality(pref.personality||"CFO");setContentLanguage(pref.contentLanguage||null);
        await locked(key,async()=>{
          if (canceled) return;
          const existing=current(key);
          const day=localDay();
          const month=day.slice(0,7);
          const legacy=current(legacyKey)?.state;
          const state=monthlyState(existing?.state || (sample ? (await api("ledger/seed?day="+day)).state : personalLedger(legacy)),month);
          const fresh={...existing,state,summary:await api("ledger/summary?day="+day,summaryState(state,month,sample)),setupDeferred:existing?.setupDeferred || false,
            overview:existing?.overview||initialOverview(sample,day)};
          if (!canceled) {
            localStorage.setItem(key,JSON.stringify(fresh));
            setData(fresh);
            if (route()!=="xray-replay" && !sample && (startBudget || !fresh.setupDeferred) && !state.budgets?.[month]) setBudget({onboarding:true});
          }
        });
      }catch(err){if(!canceled)setError(err.message)}finally{if(!canceled)setBusy(false)}
    }
    init();return ()=>{canceled=true;window.removeEventListener("hashchange",navigate);window.removeEventListener("storage",sync)};
  },[key,sample,retry,startBudget]);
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
  async function mutate(update,proposalId){
    setBusy(true);
    try{await locked(key,async()=>{
      const existing=current(key)||data;
      if(proposalId && !existing.proposals?.some(proposal=>proposal.id===proposalId)) {
        throw Error(t("This proposal has already been resolved.","इस प्रस्ताव पर पहले ही निर्णय हो चुका है।"));
      }
      const day=localDay();
      const month=day.slice(0,7);
      const state=await update(monthlyState(existing.state,month),month);
      const summary=await api("ledger/summary?day="+day,summaryState(state,month,sample));
      const next={...existing,state,summary};
      if(proposalId) next.proposals=existing.proposals.filter(proposal=>proposal.id!==proposalId);
      localStorage.setItem(key,JSON.stringify(next));setData(next);setError("");
    })}finally{setBusy(false)}
  }
  async function deferBudget() {
    try {
      await locked(key,() => {
        const next={...(current(key)||data),setupDeferred:true};
        localStorage.setItem(key,JSON.stringify(next));
        setData(next);
      });
      setBudget(null);
    } catch (err) {setError(err.message);}
  }
  async function saveBudget(limits) {
    await mutate((state,month) => ({...state,budgets:{...state.budgets,[month]:limits}}));
    setBudget(null);
  }
  async function updateProposals(update) {
    await locked(key,()=>{
      const existing=current(key)||data;
      const next={...existing,proposals:update(existing.proposals||[])};
      localStorage.setItem(key,JSON.stringify(next));
      setData(next);
    });
  }
  async function updateSplits(update) {
    await locked(key,()=>{
      const existing=current(key)||data;
      const splits=existing.splits||[];
      const updated=update(splits);
      if(updated===splits) return;
      const next={...existing,splits:updated};
      localStorage.setItem(key,JSON.stringify(next));
      setData(next);
    });
  }
  async function updateOverview(kind,update) {
    await locked(key,()=>{
      const existing=current(key)||data;
      const overview=existing.overview||initialOverview(sample,localDay());
      const next={...existing,overview:{...overview,[kind]:update(overview[kind])}};
      localStorage.setItem(key,JSON.stringify(next));
      setData(next);
    });
  }
  async function resolveProposal(proposal,status) {
    if(proposal.sample) {
      return mutate((state,currentMonth)=>{
        if(currentMonth!==proposal.month || state.reviews[currentMonth] || state.budgets?.[currentMonth]) {
          throw Error(t("The sample budget changed. Close this review to see the latest state.","नमूना बजट बदल गया है। नई स्थिति देखने के लिए समीक्षा बंद करें।"));
        }
        return {...state,reviews:{...state.reviews,[currentMonth]:status}};
      });
    }
    if(status==="dismissed") return updateProposals(proposals=>proposals.filter(item=>item.id!==proposal.id));
    return mutate(async (state,currentMonth)=>{
      const {month:approvedMonth,limits}=await api("assistant/apply?day="+localDay(),{
        ledger_snapshot:summaryState(state,currentMonth,sample),action:proposal.proposed_action,month:proposal.month,expected_limits:proposal.expected_limits
      });
      return {...state,budgets:{...state.budgets,[approvedMonth]:limits}};
    },proposal.id);
  }
  function saveExpense(original,fields) {
    return mutate(state=>{
      const stored=state.entries.find(row=>row.id===original.id);
      if(!stored || Object.keys(fields).some(key=>(stored[key]??"")!==(original[key]??""))) {
        throw Error(t("This expense changed while you were editing. Reopen it and try again.","यह खर्च संपादन के दौरान बदल गया। इसे फिर से खोलकर कोशिश करें।"));
      }
      return {...state,entries:state.entries.map(row=>row.id===original.id?{...row,...fields}:row)};
    });
  }
  if (!data) return <main className="workspace-loading">{error ? <><p role="alert">{error}</p><button onClick={()=>{setError("");setRetry(value=>value+1);}}>{t("Try again","फिर कोशिश करें")}</button></> : <p role="status">{t("Opening your workspace…","आपका कार्यक्षेत्र खुल रहा है…")}</p>}</main>;
  const hasBudget=sample || Boolean(data.state.budgets?.[month]);
  const openBudget=()=>setBudget({limits:hasBudget ? Object.fromEntries(data.summary.categories.map(row=>[row.name,row.budget])) : null});
  const openLog=()=>setLog(true);
  const openAssistant=()=>setPanel({kind:"assistant"});
  const openExpense=id=>setPanel({kind:"expense",id});
  const openCategory=name=>setPanel({kind:"category",name});
  const openBriefing=()=>setPanel({kind:"assistant",autoBrief:true});
  const openIncome=id=>setPanel({kind:"income",id});
  const openBills=id=>setPanel({kind:"bills",id});
  const overview=data.overview||initialOverview(sample,localDay());
  const selectedExpense=panel?.kind==="expense" ? data.state.entries.find(row=>row.id===panel.id) : null;
  const selectedCategory=panel?.kind==="category" ? data.summary.categories.find(row=>row.name===panel.name) : null;
  const proposals=[...(data.proposals||[])];
  if(sample&&!data.state.reviews[month]&&!data.state.budgets?.[month]&&data.state.entries.length) {
    proposals.push({id:"sample-budget",sample:true,month,expected_limits:Object.fromEntries(data.summary.categories.map(row=>[row.name,row.budget])),
      proposed_action:{type:"shift_budget",from_category:"Shopping",to_category:"Food",amount_paise:50000}});
  }
  function closePanel() {
    if(panel?.routeLink) history.replaceState(null,"","#"+tab);
    setPanel(null);
  }
  function launchTool(kind) {
    setPanel({kind,routeLink:panel?.routeLink});
  }
  function splitFromExpense(id) {
    setPanel({kind:"split",id});
  }
  function askAboutExpense(expense) {
    setPanel({kind:"assistant",subject:{expense,label:`${expense.merchant} · ${money(expense.amount_paise)}`,
      question:t("How does this fit my budget?","यह खर्च मेरे बजट में कैसे बैठता है?")}});
  }
  function askAboutCategory(category) {
    setPanel({kind:"assistant",subject:{category,label:hi?hiCategories[categories.indexOf(category)]:category,
      question:t("Am I on budget here?","क्या यह खर्च बजट के अंदर है?")}});
  }
  function dismissProposal(proposal) {
    resolveProposal(proposal,"dismissed").catch(err=>setError(err.message));
  }
  const panelTitle=panel && ({assistant:t("Voiced Assistant","आवाज़ वाला सहायक"),expense:t("Expense details","खर्च का विवरण"),
    category:t("Category details","श्रेणी का विवरण"),review:t("Review budget change","बजट बदलाव की समीक्षा"),
    income:t("Income records","आय के रिकॉर्ड"),bills:t("Bill calendar","बिल कैलेंडर"),tools:t("Tools","टूल्स"),
    split:t("Split a bill","बिल बाँटें"),xray:t("Bill Check","बिल जाँच")})[panel.kind];
  return <div className="workspace-shell" data-page={tab}>
    <aside className="workspace-sidebar">
    <header className="workspace-header">
      <a href="#dashboard" className="brand" aria-label="BachatCopilot Overview"><span className="brandmark"><i/><i/><i/></span>Bachat<span>Copilot</span></a>
      <button className="primary global-log" onClick={openLog}><Icon name="plus" size={17}/>{t("Log expense","खर्च जोड़ें")}</button>
      <details className="workspace-settings"><summary aria-label={t("Settings","सेटिंग्स")}>
        <span className="workspace-avatar"><Icon name="user" size={17}/></span>
        <span className="workspace-profile"><strong>{sample?t("Sample workspace","नमूना कार्यक्षेत्र"):t("Personal workspace","निजी कार्यक्षेत्र")}</strong><small>{t("Settings","सेटिंग्स")}</small></span>
        <span className="workspace-settings-icon"><Icon name="adjust" size={17}/></span>
      </summary>
        <div className="workspace-settings-menu">
          <button onClick={openAccess}>{t("Access mode","एक्सेस मोड")} · {({demo:"Demo",live:"Live",byok:"BYOK"})[mode]}</button>
          <button onClick={()=>preference(!hi,personality)}>{t("Language · English","भाषा · हिन्दी")}</button>
          {mode==="demo"&&!sample&&<button onClick={()=>switchView(true)}>{t("View sample data","नमूना डेटा देखें")}</button>}
        </div>
      </details>
    </header>
    <nav className="workspace-nav" aria-label={t("Main navigation","मुख्य मेनू")}>
      {tabs.map(([id,en,hindi,icon])=><a key={id} href={"#"+id} aria-current={tab===id?"page":undefined}><Icon name={icon} size={18}/>{t(en,hindi)}</a>)}
      <button type="button" className="tool-nav-button tools-trigger" aria-haspopup="dialog" aria-expanded={panel?.kind==="tools"} onClick={()=>setPanel({kind:"tools"})}>
        <Icon name="dashboard" size={18}/>{t("Tools","टूल्स")}
      </button>
      <div className="desktop-tools">{tools.map(({id,icon,label})=>
        <button key={id} type="button" className="tool-nav-button" aria-haspopup="dialog" onClick={()=>launchTool(id)}><Icon name={icon} size={18}/>{t(...label)}</button>)}
      </div>
    </nav>
    </aside>
    <main className="workspace-main">
    {sample&&tab!=="dashboard"&&<aside className="sample-banner"><strong>{t("Sample data","नमूना डेटा")}</strong><button onClick={()=>switchView(false)}>{t("Start my own budget","अपना बजट शुरू करें")}</button></aside>}
    {error&&<div className="error" role="alert">{error}<button aria-label="Dismiss message" onClick={()=>setError("")}>×</button></div>}
    {tab==="dashboard"&&<Home data={{...data,overview}} t={t} hi={hi} hasBudget={hasBudget} busy={busy} openBudget={openBudget} openAssistant={openAssistant} openBriefing={openBriefing} openLog={openLog} onExpense={openExpense} onCategory={openCategory} onIncome={openIncome} onBills={openBills} proposals={proposals} onReview={proposal=>setPanel({kind:"review",proposal})} onDismiss={dismissProposal} startPersonal={sample?()=>switchView(false):null}/>}
    {tab==="activity"&&<Activity data={{...data,overview}} t={t} hi={hi} openLog={openLog} onExpense={openExpense} onIncome={openIncome} openAssistant={openAssistant}/>}
    {tab==="budgets"&&<Budgets summary={data.summary} t={t} hi={hi} hasBudget={hasBudget} openBudget={openBudget} onCategory={openCategory} openAssistant={openAssistant}/>}
    {panel&&!budget&&<WorkspacePanel title={panelTitle} view={panel.kind} close={closePanel} t={t}>
      {panel.kind==="tools"&&<ToolsLauncher items={tools} openPanel={launchTool} t={t}/>}
      {panel.kind==="split"&&<Split key={panel.id||"split"} entries={data.state.entries} initialExpense={panel.id} splits={data.splits||[]} updateSplits={updateSplits} mode={mode} locale={hi?"hi-IN":"en-IN"} t={t}/>}
      {panel.kind==="xray"&&<Xray key={String(Boolean(panel.replay))} initialReplay={panel.replay} locale={hi?"hi-IN":"en-IN"} target={contentLanguage} t={t} record={(id,value)=>mutate(st=>({...st,savings:{...st.savings,[id]:value}}))}/>}
      {panel.kind==="assistant"&&<Assistant personality={personality} language={hi?"hi-IN":"en-IN"} target={contentLanguage} snapshot={assistantSnapshot} summary={data.summary} hasBudget={hasBudget} autoBrief={panel.autoBrief} subject={panel.subject}
        openBudget={()=>{closePanel();openBudget();}} onPersonality={next=>preference(hi,next)} onAction={assistantAction} mode={mode} openAccess={()=>{closePanel();openAccess();}} t={t}
        recordProposal={proposal=>updateProposals(items=>[proposal,...items])} resolveProposal={resolveProposal}/>}
      {selectedExpense&&<ExpenseDetail key={selectedExpense.id} row={selectedExpense} hi={hi} t={t} save={saveExpense} openAssistant={askAboutExpense} openSplit={splitFromExpense}/>}
      {(panel.kind==="income"||panel.kind==="bills")&&<OverviewRecords key={panel.kind} kind={panel.kind} records={overview[panel.kind]} initialId={panel.id} t={t} locale={hi?"hi-IN":"en-IN"} save={update=>updateOverview(panel.kind,update)}/>}
      {selectedCategory&&<div className="expense-overview"><h3>{hi?hiCategories[categories.indexOf(selectedCategory.name)]:selectedCategory.name}</h3>
        <p>{money(selectedCategory.spent)} {t("spent of","खर्च, कुल")} {money(selectedCategory.budget)} {t("budgeted","बजट में")}</p>
        <button onClick={()=>askAboutCategory(selectedCategory.name)}><Icon name="spark"/>{t("Ask about this category","इस श्रेणी के बारे में पूछें")}</button>
      </div>}
      {panel.kind==="review"&&<BudgetReview proposal={panel.proposal} resolve={async (proposal,status)=>{
        await resolveProposal(proposal,status);
        setPanel(currentPanel=>currentPanel===panel?null:currentPanel);
      }} t={t}/>}
    </WorkspacePanel>}
    {log&&<QuickLog hi={hi} t={t} close={()=>setLog(false)} save={row=>mutate(st=>({...st,entries:[...st.entries,row]}))} mode={mode} openAccess={openAccess}/>}
    {budget&&<BudgetSetup limits={budget.limits} hi={hi} t={t} save={saveBudget} close={()=>setBudget(null)} skip={budget.onboarding?deferBudget:null}/>}
    </main></div>;
}
