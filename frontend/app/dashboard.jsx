"use client";

import {useEffect,useRef,useState} from "react";
import {Icon,money,colors,categories,categoryIcons,hiCategories} from "./ui";
import {BudgetChange} from "./budget-review";
import BudgetOverview from "../components/ui/budget-overview";
import {BudgetCards,MoneyFlow,UpcomingBills} from "../components/ui/sixpence-panels";
import MoneyRiver from "../components/ui/money-river";
import {cashFlow} from "./overview-data";

export {Trend} from "../components/ui/budget-overview";

const overviewColors=["#f6d653","#2c6be7","#a9eb46","#afa2e4","#fb6c2b","#fa9fa4","#a4a4a4"];

function ExpenseRows({rows,hi,onExpense,onIncome}) {
  return rows.map(row=>{
    const index=categories.indexOf(row.category);
    return <button type="button" className={`transaction expense-row${row.income?" income-row":""}`} key={row.id} onClick={()=>row.income?onIncome(row.id):onExpense(row.id)} aria-haspopup="dialog">
      <span className="txicon" style={{"--transaction-color":row.income?"#a9eb46":overviewColors[index]}}><Icon name={row.income?"user":categoryIcons[index]}/></span>
      <span><strong>{row.merchant||row.name}</strong><small>{row.income?(hi?"आय":"Income"):hi?hiCategories[index]:row.category}{row.note&&" · "+row.note}</small></span>
      <time dateTime={row.date}>{new Date(row.date+"T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{day:"numeric",month:"short"})}</time>
      <b>{row.income?"+":"−"}{money(row.amount_paise)}</b>
      <Icon name="arrow" size={14}/>
    </button>;
  });
}

function CategoryRows({rows,hi,t,onCategory,overview=false,hasBudget=true}) {
  return rows.map(row=>{
    const index=categories.indexOf(row.name);
    const label=hi ? hiCategories[index] : row.name;
    return <button type="button" className="budget-row category-row" key={row.name} onClick={()=>onCategory(row.name)} aria-haspopup="dialog">
      {overview ? <span className="category-dot" style={{background:overviewColors[index]}} aria-hidden="true"/> : <span className="txicon" style={{color:colors[index]}}><Icon name={categoryIcons[index]}/></span>}
      <span className="budget-row-name"><strong>{label}</strong>
        {!overview&&<span className="budget-track" aria-hidden="true"><span style={{width:Math.min(100,row.percent)+"%",background:colors[index]}}/></span>}
      </span>
      <span className="budget-row-amount"><strong>{money(row.spent)}</strong>{hasBudget&&<small>{t("of","/")} {money(row.budget)}</small>}</span>
      <Icon name="arrow" size={14}/>
    </button>;
  });
}

function NeedsReview({proposals,busy,t,onReview,onDismiss}) {
  if(!proposals.length) return null;
  return <section className="card needs-review" aria-labelledby="home-review-title">
    <h2 id="home-review-title">{t("Needs review","समीक्षा करें")}</h2>
    {proposals.map(proposal=><article className="review-item" key={proposal.id}>
      <div><h3>{proposal.sample?t("Sample budget suggestion","नमूना बजट सुझाव"):t("Assistant budget proposal","सहायक का बजट प्रस्ताव")}</h3><BudgetChange proposal={proposal} t={t}/></div>
      <div className="review-actions"><button disabled={busy} onClick={()=>onReview(proposal)} aria-haspopup="dialog">{t("Review","जाँचें")}</button><button disabled={busy} onClick={()=>onDismiss(proposal)}>{t("Dismiss","हटाएँ")}</button></div>
    </article>)}
  </section>;
}

function latest(rows) {
  return rows.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
}

export default function Home({data,t,hi,busy,hasBudget,openBudget,openAssistant,openBriefing,openLog,onExpense,onCategory,onIncome,onBills,proposals,onReview,onDismiss,startPersonal}) {
  const [riverOpen,setRiverOpen]=useState(false);
  const riverTrigger=useRef(null);
  const riverTitle=useRef(null);
  useEffect(()=>{
    if(!riverOpen) return;
    riverTitle.current?.focus({preventScroll:true});
    riverTitle.current?.scrollIntoView({block:"nearest"});
  },[riverOpen]);

  function closeRiver() {
    setRiverOpen(false);
    riverTrigger.current?.focus();
  }
  const {state,summary:s}=data;
  const {income,bills,history}=data.overview;
  const categoriesBySpend=s.categories.filter(row=>row.spent>0).sort((a,b)=>b.spent-a.spent);
  const today=`${s.month}-${String(s.day).padStart(2,"0")}`;
  const date=new Date(today+"T12:00:00");
  const locale=hi?"hi-IN":"en-IN";
  const month=date.toLocaleDateString(locale,{month:"long"});
  const recent=latest([...state.entries,...income.map(row=>({...row,income:true}))].filter(row=>row.date<=today)).slice(0,5);
  const flow=cashFlow({entries:state.entries,income,history,today,locale});
  const sampleReview=proposals.length>0&&proposals.every(proposal=>proposal.sample);
  const review=<NeedsReview proposals={proposals} busy={busy} t={t} onReview={onReview} onDismiss={onDismiss}/>;
  return <div className="home-screen sixpence-home">
    <div className="workspace-heading overview-heading">
      <div><h1>{t("Overview","अवलोकन")}</h1><div className="sixpence-heading-meta">
        <time dateTime={today}>{date.toLocaleDateString(locale,{weekday:"long",day:"numeric",month:"long"})}</time>
        {startPersonal&&<span className="sixpence-sample"><strong>{t("Sample data","नमूना डेटा")}</strong><button onClick={startPersonal}>{t("Start my own budget","अपना बजट शुरू करें")}</button></span>}
      </div></div>
      <AssistantLauncher t={t} open={openAssistant}/>
    </div>
    <div className="sixpence-grid">
    <BudgetOverview summary={s} hasBudget={hasBudget} month={month} t={t} openBudget={openBudget} openIncome={onIncome} openLog={openLog}/>
    {!sampleReview&&review}
    <BudgetCards rows={s.categories} hasBudget={hasBudget} hi={hi} t={t} openBudget={openBudget} onCategory={onCategory}/>
    <MoneyFlow months={flow} t={t} onIncome={onIncome} riverOpen={riverOpen} riverTrigger={riverTrigger} onRiver={()=>setRiverOpen(value=>!value)}/>
      <section className="card overview-spending">
        <div className="section-title"><h2>{t(`Spent in ${month}`,`${month} में खर्च`)}</h2>{hasBudget&&<small>{money(Math.abs(s.left))} {s.left<0?t("over","अधिक"):t("left","शेष")}</small>}</div>
        <p className="overview-spend-total"><strong>{money(s.spent)}</strong>{hasBudget&&<span>{t("of","कुल")} {money(s.budget)}</span>}</p>
        <div className="overview-spend-track" aria-hidden="true">{categoriesBySpend.map(row=><span key={row.name} style={{width:`${row.spent/Math.max(s.budget,s.spent,1)*100}%`,background:overviewColors[categories.indexOf(row.name)]}}/>)}</div>
        {categoriesBySpend.length ? <CategoryRows rows={categoriesBySpend.slice(0,4)} hi={hi} t={t} onCategory={onCategory} overview hasBudget={hasBudget}/>
          : <p>{t("Category spending appears after you log an expense.","खर्च दर्ज करने पर श्रेणी का खर्च यहाँ दिखेगा।")}</p>}
      </section>
    <div id="overview-money-river" className="overview-money-river" hidden={!riverOpen}>
      {riverOpen&&<MoneyRiver entries={state.entries} income={income} history={history} today={today} t={t} locale={locale} close={closeRiver} titleRef={riverTitle} onLogIncome={onIncome} onLogExpense={openLog}/>}
    </div>
    <section className="card overview-recent">
      <div className="section-title"><h2>{t("Latest transactions","हाल के लेनदेन")}</h2><a href="#activity">{t("All transactions","सभी लेनदेन")}</a></div>
      {recent.length ? <ExpenseRows rows={recent} hi={hi} onExpense={onExpense} onIncome={onIncome}/> : <p>{t("Your logged income and expenses will appear here.","दर्ज आय और खर्च यहाँ दिखेंगे।")}</p>}
    </section>
    <UpcomingBills bills={bills} today={today} locale={locale} t={t} onBills={onBills}/>
    {sampleReview&&review}
    </div>
    <div className="sixpence-shortcuts">
      <a href="#xray"><Icon name="scan"/>{t("Check a bill","बिल जाँचें")}</a>
      <button onClick={openBriefing} aria-haspopup="dialog"><Icon name="play"/>{t("Play daily briefing","दैनिक सार सुनें")}</button>
    </div>
  </div>;
}

function AssistantLauncher({t,open}) {
  return <button className="assistant-launcher" aria-haspopup="dialog" onClick={open}><Icon name="spark" size={17}/>{t("Ask Assistant","सहायक से पूछें")}</button>;
}

export function Activity({data,hi,t,openLog,onExpense,onIncome,openAssistant}) {
  const {state,summary}=data;
  const recurring=summary.recurring?.items || [];
  const rows=[...state.entries,...data.overview.income.map(row=>({...row,income:true}))];
  return <>
    <div className="workspace-heading"><h1>{t("Transactions","लेनदेन")}</h1><div className="heading-actions"><button onClick={()=>onIncome()}>{t("Log income","आय जोड़ें")}</button><AssistantLauncher t={t} open={openAssistant}/></div></div>
    <section className="card activity-screen"><h2>{t("Income and expenses","आय और खर्च")}</h2>
      {rows.length ? <ExpenseRows rows={latest(rows)} hi={hi} onExpense={onExpense} onIncome={onIncome}/> : <><p>{t("Your logged income and expenses will appear here.","दर्ज आय और खर्च यहाँ दिखेंगे।")}</p><button onClick={openLog}>{t("Log your first expense","पहला खर्च दर्ज करें")}</button></>}
    </section>
    {recurring.length>0&&<section className="card activity-screen"><div className="section-title"><h2>{t("Recurring expenses","नियमित खर्च")}</h2><strong>{money(summary.recurring.total_paise)}</strong></div>
      <p>{t("Detected in expenses already logged this month.","इस महीने दर्ज खर्चों में मिले नियमित भुगतान।")}</p>
      {recurring.map(row=><div className="transaction" key={row.kind+row.merchant}><span className="txicon"><Icon name={row.kind==="Rent"?"rent":"calendar"}/></span><div><strong>{row.merchant}</strong><small>{row.kind}</small></div><b>{money(row.amount_paise)}</b></div>)}
    </section>}
  </>;
}

export function Budgets({summary,hi,t,hasBudget,openBudget,onCategory,openAssistant}) {
  return <>
    <div className="workspace-heading"><h1>{t("Budgets","बजट")}</h1><div className="heading-actions"><AssistantLauncher t={t} open={openAssistant}/><button className="primary" onClick={openBudget}>{hasBudget ? t("Edit budget","बजट बदलें") : t("Set monthly budget","मासिक बजट तय करें")}</button></div></div>
    {hasBudget ? <section className="card budget-screen">
      <h2>{t("Monthly budget","मासिक बजट")}</h2><p className="home-amount">{money(summary.budget)}</p><p>{money(summary.spent)} {t("spent this month","इस महीने खर्च")}</p>
      <CategoryRows rows={summary.categories} hi={hi} t={t} onCategory={onCategory}/>
    </section> : <p>{t("Set a monthly limit to track how much you have left in each category.","हर श्रेणी में बची राशि देखने के लिए मासिक सीमा तय करें।")}</p>}
  </>;
}
