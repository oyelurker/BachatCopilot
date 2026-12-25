"use client";

import {useState} from "react";
import {api,decimal,localDay,money} from "./ui";

export default function OverviewRecords({kind,records,initialId,save,t,locale}) {
  const income=kind==="income";
  const [editId,setEditId]=useState(initialId||null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const edited=records.find(row=>row.id===editId);
  const sorted=records.slice().sort((a,b)=>income?b.date.localeCompare(a.date):a.date.localeCompare(b.date));

  async function submit(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const fields=new FormData(form);
    setBusy(true);setError("");
    try {
      const {merchant,amount_paise}=await api("ledger/entry",{merchant:fields.get("name"),amount:fields.get("amount"),category:income?"Transfers":"Bills"});
      const row={id:edited?.id||crypto.randomUUID(),name:merchant,amount_paise,date:fields.get("date"),...(edited?.paid?{paid:true}:{})};
      await save(current=>edited?current.map(item=>item.id===edited.id?row:item):[row,...current]);
      setEditId(null);
      form.reset();
    } catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }

  async function toggleBill(row) {
    setBusy(true);setError("");
    try {await save(current=>current.map(item=>item.id===row.id?{...item,paid:!item.paid}:item));}
    catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }

  return <div className="overview-records">
    <form key={editId||"new"} onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>{edited?t("Edit record","रिकॉर्ड बदलें"):income?t("Log income","आय जोड़ें"):t("Add a bill","बिल जोड़ें")}</legend>
        <label>{income?t("Source","आय का स्रोत"):t("Bill name","बिल का नाम")}<input name="name" required maxLength={100} defaultValue={edited?.name} placeholder={income?t("e.g. Salary","जैसे वेतन"):t("e.g. Electricity","जैसे बिजली")}/></label>
        <div className="pair">
          <label>{t("Amount (₹)","राशि (₹)")}<input name="amount" required type="number" min=".01" step=".01" defaultValue={edited?decimal(edited.amount_paise):undefined}/></label>
          <label>{income?t("Received on","मिलने की तारीख"):t("Due date","देय तारीख")}<input name="date" required type="date" max={income?localDay():undefined} defaultValue={edited?.date||localDay()}/></label>
        </div>
        <div className="actions">
          {edited&&<button type="button" onClick={()=>setEditId(null)}>{t("Cancel","रद्द करें")}</button>}
          <button className="primary">{edited?t("Save changes","बदलाव सहेजें"):income?t("Save income","आय सहेजें"):t("Save bill","बिल सहेजें")}</button>
        </div>
      </fieldset>
    </form>
    {error&&<p role="alert">{error}</p>}
    {!!sorted.length&&<ul>{sorted.map(row=><li key={row.id}>
      <div><strong>{row.name}</strong><small>{new Date(`${row.date}T12:00:00`).toLocaleDateString(locale,{dateStyle:"medium"})}{row.paid&&` · ${t("Paid","चुकाया गया")}`}</small></div>
      <b>{money(row.amount_paise)}</b>
      <button disabled={busy} onClick={()=>{setError("");setEditId(row.id);}}>{t("Edit","बदलें")}</button>
      {!income&&<button disabled={busy} onClick={()=>toggleBill(row)}>{row.paid?t("Mark unpaid","अवैतनिक करें"):t("Mark paid","भुगतान दर्ज करें")}</button>}
    </li>)}</ul>}
  </div>;
}
