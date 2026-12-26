"use client";

import {Icon,money} from "../../app/ui";

export function Trend({s,hasBudget=true,t}) {
  const ceiling=Math.max(hasBudget ? s.budget : 0,s.spent,1);
  const y=amount=>92-84*amount/ceiling;
  const line=s.daily.map((amount,index)=>`${index ? "L" : "M"}${index*420/s.days} ${y(amount)}`).join(" ");
  const end=s.day*420/s.days;
  return <div className="trend">
    <svg viewBox="0 0 420 100" preserveAspectRatio="none" role="img" aria-label={hasBudget ? t("Cumulative spending compared with budget pace","खर्च और बजट की गति") : t("Cumulative spending this month","इस महीने का कुल खर्च")}>
      {[12,52,92].map(height=><path key={height} d={`M0 ${height}H420`} className="trend-grid" strokeDasharray="3 4"/>)}
      {hasBudget&&<path d={`M0 92L420 ${y(s.budget)}`} className="trend-budget" strokeWidth="1.6" strokeDasharray="5 5" vectorEffect="non-scaling-stroke"/>}
      <path d={`${line} L${end} 92 H0 Z`} fill="currentColor" opacity=".09"/>
      <path d={line} fill="none" className="trend-actual" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      <circle cx={end} cy={y(s.spent)} r="2.5" className="trend-point" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
    </svg>
    <div className="axis"><span>01</span><span>10</span><span>20</span><span>{s.days}</span></div>
  </div>;
}

export function BalanceTrend({summary,hasBudget,t}) {
  const values=summary.daily.map(amount=>hasBudget?summary.budget-amount:amount);
  const min=Math.min(...values);
  const max=Math.max(...values);
  const y=value=>67-(value-min)*48/Math.max(1,max-min);
  const step=414/Math.max(1,values.length-1);
  const path=values.slice(1).reduce((result,value,i)=>`${result}H${3+(i+1)*step}V${y(value)}`,`M3 ${y(values[0])}`);
  return <svg className="sixpence-balance-trend" viewBox="0 0 420 73" preserveAspectRatio="none" role="img" aria-label={hasBudget?t("Remaining budget this month","इस महीने का बचा बजट"):t("Spending this month","इस महीने का खर्च")}>
    <path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
    <circle cx={3+(values.length-1)*step} cy={y(values.at(-1))} r="3" fill="currentColor"/>
  </svg>;
}

export default function BudgetOverview({summary,hasBudget,month,t,openBudget,openIncome,openLog}) {
  const {left,spent,budget}=summary;
  const amount=money(hasBudget ? Math.abs(left) : spent);
  const label=hasBudget
    ? (left<0 ? t("Over budget this month","इस महीने बजट से अधिक") : t("Available to spend","खर्च के लिए उपलब्ध"))
    : t("Spent this month","इस महीने खर्च");

  return <section className="home-balance sixpence-balance" aria-labelledby="overview-balance-label">
    <div className="sixpence-balance-heading">
      <h2 id="overview-balance-label">{label}</h2>
      <div className="sixpence-balance-actions">
        <button onClick={openLog}><Icon name="plus" size={16}/>{t("Log expense","खर्च जोड़ें")}</button>
        <button onClick={()=>openIncome()}><Icon name="down" size={16}/>{t("Log income","आय जोड़ें")}</button>
        <a href="#split"><Icon name="split" size={16}/>{t("Split with UPI","UPI से बाँटें")}</a>
      </div>
    </div>
    <div className="overview-balance-copy">
      <p className="home-amount overview-amount" data-compact={amount.length>12 || undefined}>{amount}</p>
      {hasBudget ? <p className="home-caption"><strong>{money(spent)}</strong> {t("spent of","खर्च, कुल")} <strong>{money(budget)}</strong> {t("budgeted","बजट में")}</p>
        : <button className="primary" onClick={openBudget}>{t("Set monthly budget","मासिक बजट तय करें")}</button>}
    </div>
    {(hasBudget||spent>0)&&<div className="sixpence-trend">
      <div className="overview-chart-heading"><h3>{hasBudget?t("Budget remaining this month","इस महीने का बचा बजट"):t("Spending this month","इस महीने का खर्च")}</h3><time dateTime={summary.month}>{month}</time></div>
      <BalanceTrend summary={summary} hasBudget={hasBudget} t={t}/>
    </div>}
  </section>;
}
