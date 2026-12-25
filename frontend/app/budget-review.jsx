"use client";

import {useState} from "react";
import {money,categories,hiCategories} from "./ui";

export function budgetChanges({proposed_action:action,expected_limits:limits}) {
  return action.type==="shift_budget"
    ? [[action.from_category,limits[action.from_category]-action.amount_paise],[action.to_category,limits[action.to_category]+action.amount_paise]]
    : [[action.category,action.new_limit_paise]];
}

export function BudgetChange({proposal,t}) {
  return <dl className="proposal-limits">{budgetChanges(proposal).map(([category,limit])=>
    <div key={category}><dt>{t(category,hiCategories[categories.indexOf(category)])}</dt><dd>{money(proposal.expected_limits[category])} → {money(limit)}</dd></div>)}</dl>;
}

export default function BudgetReview({proposal,resolve,t}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function decide(status) {
    setBusy(true);
    setError("");
    try {await resolve(proposal,status);}
    catch(err) {setError(err.message);setBusy(false);}
  }
  return <div className="review-panel-content">
    <BudgetChange proposal={proposal} t={t}/>
    {error&&<p role="alert">{error}</p>}
    <div className="review-actions">
      <button className="primary" disabled={busy} onClick={()=>decide("approved")}>{t("Approve","स्वीकारें")}</button>
      <button disabled={busy} onClick={()=>decide("dismissed")}>{t("Dismiss","हटाएँ")}</button>
    </div>
  </div>;
}
