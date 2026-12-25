"use client";
import { useState } from "react";
import {api,money} from "./ui";

export function Comparison({analysis,t}) {
  const [adjusted, setAdjusted] = useState(true);
  return <section className="panel comparison"><div><small>{adjusted ? t("Proposed payment","प्रस्तावित भुगतान") : t("Original quote","मूल अनुमान")}</small><h2>{adjusted && analysis.original_paise !== analysis.proposed_paise && <del>{money(analysis.original_paise)} </del>}{money(adjusted ? analysis.proposed_paise : analysis.original_paise)}</h2>
    <span className="pill green">{analysis.estimate_reduction_percent}% {t("potential savings","संभावित बचत")}</span></div>
    <button aria-pressed={adjusted} onClick={()=>setAdjusted(!adjusted)}>{t("Apply savings","बचत लागू करें")}</button></section>;
}
export function Payment({id,analysis,record,t}) {
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    const paid = new FormData(e.currentTarget).get("paid");
    setBusy(true);
    try {
      const result = await api("ledger/outcome",{original_paise:analysis.original_paise,paid});
      await record(id,result.saved_paise);
      setStatus(t("Recorded savings","दर्ज बचत") + " · " + money(result.saved_paise));
    } catch(err){setStatus(err.message)} finally {setBusy(false)}
  }
  return <form className="panel payment-card" onSubmit={save}><label><strong>{t("What did you pay?","आपने कितना चुकाया?")}</strong>
    <input required name="paid" type="number" min="0" step=".01" placeholder="₹ 0.00"/></label>
    <button className="primary" disabled={busy}>{t("Save outcome","परिणाम सहेजें")}</button><span role="status">{status}</span></form>;
}
