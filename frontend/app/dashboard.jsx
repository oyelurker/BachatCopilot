"use client";
import {useState} from "react";
import {Icon, money, colors, categories, categoryIcons, hiCategories} from "./ui";

export function Trend({s,t}) {
  const ceiling = Math.max(s.budget, s.spent, 1);
  const y = n => 92 - 84*n/ceiling;
  const line = s.daily.map((v,i)=>(i?"L":"M") + (i*420/s.days).toFixed(2)+" "+y(v).toFixed(2)).join(" ");
  const end = (s.day*420/s.days).toFixed(2);
  return <div className="trend"><svg viewBox="0 0 420 100" preserveAspectRatio="none" role="img" aria-label={t("Cumulative spending compared with budget pace","खर्च और बजट की गति")}>
    <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#a8c6ff" stopOpacity=".30"/><stop offset="1" stopColor="#a8c6ff" stopOpacity=".02"/></linearGradient></defs>
    {[12,52,92].map(h=><path key={h} d={`M0 ${h}H420`} className="trend-grid" strokeDasharray="3 4"/>)}
    <path d={`M0 92L420 ${y(s.budget)}`} className="trend-budget" strokeWidth="1.6" strokeDasharray="5 5"/>
    <path d={line+" L"+end+" 98 H0 Z"} fill="url(#wash)"/><path d={line} fill="none" className="trend-actual" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
    <circle cx={end} cy={y(s.spent)} r="4" className="trend-point" strokeWidth="2"/></svg>
    <div className="axis"><span>01</span><span>10</span><span>20</span><span>{s.days}</span></div></div>;
}
export default function Dashboard({data,t,hi,openLog,change,reset,busy}) {
  const {state,summary:s}=data;
  const [all,setAll]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const list=state.entries.filter(e=>e.date.startsWith(s.month)).slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
  const dateLabel=new Date(s.month+"-01T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{month:"long",year:"numeric"});
  const review=state.reviews[s.month] || (state.budgets?.[s.month] ? "dismissed" : null);
  const cat=name=>hi?hiCategories[categories.indexOf(name)]:name;
  const decide=value=>change(st=>({...st,reviews:{...st.reviews,[s.month]:value}}));
  return <>
    <div className="page-heading"><div><span className="month"><Icon name="calendar" size={15}/>{dateLabel}</span><h1>{t("Monthly overview","महीने का सार")}</h1></div><button className="primary" onClick={openLog}><Icon name="plus"/>{t("Quick log","खर्च जोड़ें")}</button></div>
    <div className="bento-grid dashboard-top">
      <section className="card pace">
        <div className="pace-body">
          <div className="card-heading"><span className="iconbox blue"><Icon name="wallet"/></span><h2>{t("Monthly spend pace","मासिक खर्च की गति")}</h2></div>
          <div className="balance">{money(Math.abs(s.left))}<span>{s.left<0?t("over","अधिक"):t("left","शेष")}</span></div>
          <div className="budget-line"><span>{t("out of","कुल")} <b>{money(s.budget)}</b> {t("budgeted","बजट में")}</span><span className={"pill "+(s.pace<0?"red":"green")}><Icon name="down" size={14}/>{money(Math.abs(s.pace))} {s.pace<0?t("over pace","गति से ऊपर"):t("under pace","गति से कम")}</span></div>
        </div>
        <div className="pace-chart">
          <Trend s={s} t={t}/>
          <div className="chart-key"><i/>{t("Actual spend","वास्तविक खर्च")}<i/>{t("Budget pace","बजट गति")}</div>
        </div>
        <div className="saved"><Icon name="scan" size={17}/>{t("Total saved via X-Ray","एक्स-रे से कुल बचत")}<strong className="pill green">{money(s.saved)}</strong></div>
      </section>
      <section className="card review"><div className="card-heading"><span className="iconbox violet"><Icon name="spark"/></span><h2>{t("To review","समीक्षा करें")}</h2><span className="count">{review||!list.length?"0":"1"}</span></div>
        <div className="review-detail">{!review && list.length>0?<><h3>{t("Give Food a little room","खाने का बजट बढ़ाएँ")}</h3><p>{t("Move ₹500 from Shopping to Food within this month’s budget.","इस महीने खरीदारी से ₹500 खाने के बजट में डालें।")}</p>
        <div className="review-actions"><button className="primary" disabled={busy} onClick={()=>decide("approved")}><Icon name="check" size={16}/>{t("Approve","स्वीकारें")}</button><button disabled={busy} onClick={()=>decide("dismissed")}>{t("Dismiss","हटाएँ")}</button></div></>:<><h3>{t("All caught up","समीक्षा पूरी")}</h3><p>{review==="approved"?t("₹500 moved from Shopping to Food.","₹500 खाने के बजट में जोड़े गए।"):t("No budget changes to review.","समीक्षा के लिए कोई बदलाव नहीं है।")}</p></>}</div>
      </section>
    </div>
    <div className="bento-grid dashboard-detail">
      <div className="bento-stack">
        <section className="card categories"><div className="section-title"><h2>{t("Category budgets","श्रेणी बजट")}</h2><button className="text-btn" onClick={()=>setExpanded(!expanded)}>{expanded?t("Show less","कम देखें"):t("View all","सभी देखें")} <Icon name="arrow" size={15}/></button></div>
          <div className="ring-grid">{s.categories.slice(0,expanded?7:5).map(({name,spent,budget,percent},i)=><div className="ring-item" key={name}>
            <div className="ring" style={{"--tint":colors[i],"--pct":Math.min(100,percent)+"%"}}><span><Icon name={categoryIcons[i]} size={24}/></span></div>
            <strong>{cat(name)}</strong><b>{money(spent)}</b><small>{t("of","/")} {money(budget)}</small></div>)}</div></section>
        <section className="card activity"><div className="section-title"><h2>{t("Recent activity","हाल के खर्च")}</h2>{list.length>5&&<button className="text-btn" onClick={()=>setAll(!all)}>{all?t("Show less","कम देखें"):t("View all","सभी देखें")} <Icon name="arrow" size={15}/></button>}</div>
          {!list.length&&<p>{t("Your ledger is empty. Quick log adds your first expense.","खर्च जोड़कर शुरुआत करें।")}</p>}
          {list.slice(0,all?undefined:5).map(row=>{const i=categories.indexOf(row.category);return <div className="transaction" key={row.id}><span className="txicon" style={{color:colors[i]}}><Icon name={categoryIcons[i]}/></span><div><strong>{row.merchant}</strong><small>{cat(row.category)}{row.note&&" · "+row.note}</small></div><time>{new Date(row.date+"T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{day:"numeric",month:"short"})}</time><b>−{money(row.amount_paise)}</b></div>})}
        </section>
      </div>
      <section className="card activity recurring"><div className="section-title"><h2>{t("Recurring & Subscriptions","नियमित खर्च और सदस्यताएँ")}</h2></div>
      {s.recurring?.items.length?<><div className="recurring-total"><strong>{money(s.recurring.total_paise)}</strong><small>{t("paid this month","इस महीने चुकाए")}</small></div>
      {s.recurring.items.map(row=><div className="transaction" key={row.kind+row.merchant}><span className="txicon blue"><Icon name={row.kind==="Rent"?"rent":"calendar"}/></span><div><strong>{row.merchant}</strong><small>{row.kind}</small></div><b>{money(row.amount_paise)}</b></div>)}</>:<p>{t("No recurring charges detected this month.","इस महीने कोई नियमित भुगतान नहीं मिला।")}</p>}
    </section></div><button className="reset" disabled={busy} onClick={reset}>{t("Reset / Start empty","रीसेट / खाली शुरू करें")}</button>
  </>;
}
