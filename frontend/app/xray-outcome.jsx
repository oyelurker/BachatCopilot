"use client";
import { useState } from "react";
import {api,decimal,money} from "./ui";

export function Comparison({analysis,t,apply}) {
  return <section className="panel comparison"><div><small>{t("Proposed payment","प्रस्तावित भुगतान")}</small><h2>{analysis.original_paise !== analysis.proposed_paise && <del>{money(analysis.original_paise)} </del>}{money(analysis.proposed_paise)}</h2>
    <span className="pill green">{analysis.estimate_reduction_percent}% {t("potential savings","संभावित बचत")}</span></div>
    <button type="button" onClick={()=>apply(decimal(analysis.proposed_paise))}>{t("Apply savings","बचत लागू करें")}</button></section>;
}
export function Payment({id,analysis,record,t,paid,setPaid}) {
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await api("ledger/outcome",{original_paise:analysis.original_paise,paid});
      await record(id,result.saved_paise);
      setStatus(t("Recorded savings","दर्ज बचत") + " · " + money(result.saved_paise));
    } catch(err){setStatus(err.message)} finally {setBusy(false)}
  }
  return <form className="panel payment-card" onSubmit={save}><label><strong>{t("What did you pay?","आपने कितना चुकाया?")}</strong>
    <input required name="paid" type="number" min="0" step=".01" placeholder="₹ 0.00" value={paid} onChange={event=>setPaid(event.target.value)}/></label>
    <button className="primary" disabled={busy}>{t("Save outcome","परिणाम सहेजें")}</button><span role="status">{status}</span></form>;
}
