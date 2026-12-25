"use client";

// Card stack, rosette, cash-flow chart and bills layout adapted from
// RenderLoop UI's MIT-licensed Sixpence money dashboard. See SIXPENCE-LICENSE.txt.
import {useState} from "react";
import {Icon,categories,hiCategories,money} from "../../app/ui";
import {addDays} from "../../app/overview-data";

function Rosette() {
  const count=30;
  return <svg viewBox="-100 -100 200 200" className="sixpence-rosette" fill="none" stroke="currentColor" strokeWidth=".55" aria-hidden="true">
    {Array.from({length:count},(_,i)=><ellipse key={i} rx="98" ry="36" transform={`rotate(${i*180/count})`}/>)}
    {Array.from({length:count/2},(_,i)=><ellipse key={`inner-${i}`} rx="52" ry="15" transform={`rotate(${i*360/count+4})`}/>)}
  </svg>;
}

const cardColors=["orange","blue","lime"];

export function BudgetCards({rows,hasBudget,hi,t,openBudget,onCategory}) {
  const featured=["Food","Travel","Bills"].map(name=>rows.find(row=>row.name===name)).filter(Boolean);
  const [picked,setPicked]=useState(null);
  const front=featured.find(row=>row.name===picked)||featured[0];
  const order=front?[...featured.filter(row=>row!==front).reverse(),front]:[];
  return <section className="card sixpence-cards" aria-labelledby="overview-cards-title">
    <div className="section-title"><h2 id="overview-cards-title">{t("Budget cards","बजट कार्ड")}</h2>{hasBudget&&<small>{t("Tap a card to bring it forward","कार्ड आगे लाने के लिए टैप करें")}</small>}</div>
    {hasBudget&&front?<>
      <div className="sixpence-card-stack">
        {featured.map((row,i)=>{
          const depth=order.length-1-order.indexOf(row);
          const title=hi?hiCategories[categories.indexOf(row.name)]:row.name;
          return <button type="button" key={row.name} data-tone={cardColors[i]} aria-pressed={depth===0} className="sixpence-budget-card" style={{"--depth":depth,"--slot":order.indexOf(row)}} onClick={()=>setPicked(row.name)}>
            <Rosette/><strong>{title}</strong><b>{money(row.budget)}</b><small>{t("Monthly budget","मासिक बजट")}</small><span className="sixpence-card-mark" aria-hidden="true">₹</span>
          </button>;
        })}
      </div>
      <div className="sixpence-card-footer"><p role="status">{money(front.spent)} {t("spent this month","इस महीने खर्च")}</p><button onClick={()=>onCategory(front.name)}>{t("View budget","बजट देखें")}</button></div>
    </>:<div className="sixpence-empty-cards"><p>{t("Set a budget to track Food, Travel, and Bills here.","खाना, सफ़र और बिल यहाँ देखने के लिए बजट तय करें।")}</p><button onClick={openBudget}>{t("Set monthly budget","मासिक बजट तय करें")}</button></div>}
  </section>;
}

export function MoneyFlow({months,t,onIncome,riverOpen,onRiver,riverTrigger}) {
  const [picked,setPicked]=useState(null);
  const selected=months.find(row=>row.month===picked)||months.at(-1);
  const high=Math.max(1,...months.flatMap(row=>[row.incoming,row.outgoing]));
  const net=selected.incoming-selected.outgoing;
  function arrow(event) {
    if(!["ArrowLeft","ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const next=months.indexOf(selected)+(event.key==="ArrowRight"?1:-1);
    event.currentTarget.querySelectorAll("button")[next]?.focus();
  }
  return <section className="card sixpence-flow" aria-labelledby="overview-flow-title">
    <div className="sixpence-flow-heading">
      <div><h2 id="overview-flow-title">{t("Money in and out","आय और खर्च")}</h2><p aria-live="polite">{selected.name}</p></div>
      <dl><div><dt><i className="sixpence-in"/>{t("In","आय")}</dt><dd>{money(selected.incoming)}</dd></div>
        <div><dt><i className="sixpence-out"/>{t("Out","खर्च")}</dt><dd>{money(selected.outgoing)}</dd></div>
        <div><dt>{t("Kept","शेष")}</dt><dd className={net<0?"sixpence-negative":"sixpence-positive"}>{money(net)}</dd></div></dl>
    </div>
    <div className="sixpence-bars" role="group" aria-label={t("Pick a month","महीना चुनें")} onKeyDown={arrow}>
      {months.map(row=><button key={row.month} type="button" aria-pressed={row===selected} tabIndex={row===selected?0:-1} aria-label={`${row.name}: ${t("in","आय")} ${money(row.incoming)}, ${t("out","खर्च")} ${money(row.outgoing)}`} onClick={()=>setPicked(row.month)} onFocus={()=>setPicked(row.month)}>
        <span className="sixpence-bar-pair" aria-hidden="true"><i className="sixpence-in" style={{height:`${row.incoming/high*100}%`}}/><i className="sixpence-out" style={{height:`${row.outgoing/high*100}%`}}/></span>
        <span>{row.short}</span>
      </button>)}
    </div>
    <div className="sixpence-flow-actions">
      <button className="sixpence-text-button" onClick={()=>onIncome()}>{t("Manage income","आय प्रबंधित करें")}</button>
      <button className="sixpence-text-button" ref={riverTrigger} aria-controls="overview-money-river" aria-expanded={riverOpen} onClick={onRiver}>
        {riverOpen?t("Hide money flow","पैसे का प्रवाह छिपाएँ"):t("View money flow","पैसे का प्रवाह देखें")}<Icon name="arrow" size={14}/>
      </button>
    </div>
  </section>;
}

export function UpcomingBills({bills,today,locale,t,onBills}) {
  const week=Array.from({length:7},(_,i)=>addDays(today,i));
  const due=bills.filter(row=>!row.paid&&week.includes(row.date)).sort((a,b)=>a.date.localeCompare(b.date));
  const total=due.reduce((sum,row)=>sum+row.amount_paise,0);
  function weekday(iso,length) {
    return new Date(`${iso}T12:00:00`).toLocaleDateString(locale,{weekday:length});
  }
  return <section className="card sixpence-bills" aria-labelledby="overview-bills-title">
    <div className="section-title"><h2 id="overview-bills-title">{t("Due this week","इस हफ़्ते के बिल")}</h2><strong>{money(total)}</strong></div>
    <ol className="sixpence-week" aria-label={t("The next seven days","अगले सात दिन")}>
      {week.map((iso,i)=><li key={iso} aria-current={i===0?"date":undefined}>
        <time dateTime={iso}><small>{weekday(iso,"short")}</small><strong>{Number(iso.slice(-2))}</strong></time>
        <span className="sixpence-due-dot" data-due={due.some(row=>row.date===iso)||undefined} aria-hidden="true"/>
      </li>)}
    </ol>
    {due.length?<ul className="sixpence-due-list">{due.map(row=><li key={row.id}><button onClick={()=>onBills(row.id)}>
      <strong>{row.name}</strong><small>{weekday(row.date,"long")}</small><b>{money(row.amount_paise)}</b>
    </button></li>)}</ul>:<p>{t("Nothing is scheduled for the next seven days.","अगले सात दिनों के लिए कोई बिल तय नहीं है।")}</p>}
    <button className="sixpence-text-button" onClick={()=>onBills()}>{t("All bills","सभी बिल")} <Icon name="arrow" size={14}/></button>
  </section>;
}
