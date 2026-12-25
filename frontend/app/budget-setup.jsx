"use client";

import {useEffect,useRef,useState} from "react";
import {categories,decimal,hiCategories,money} from "./ui";

const weights = [18,10,8,13,40,7,4];

function paise(value) {
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2,"0"));
  return amount <= 10 ** 12 ? amount : null;
}

function allocate(total) {
  const values = weights.map(weight => Math.floor(total * weight / 100));
  values[4] += total - values.reduce((sum,value) => sum + value,0);
  return values.map(decimal);
}

export default function BudgetSetup({limits,hi,t,save,close,skip}) {
  const dialog = useRef(null);
  const [step,setStep] = useState(limits ? 2 : 1);
  const [target,setTarget] = useState(limits ? decimal(Object.values(limits).reduce((sum,value) => sum + value,0)) : "");
  const [values,setValues] = useState(limits ? categories.map(category => decimal(limits[category] ?? 0)) : null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const entered = values?.map(paise);
  const allocated = entered?.reduce((sum,amount) => sum + (amount ?? 0),0) ?? 0;
  const startingLimit = limits ? Object.values(limits).reduce((sum,value) => sum + value,0) : paise(target);
  const difference = (startingLimit ?? 0) - allocated;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (step === 1) {
      const amount = paise(target);
      if (!amount) {
        setError(t("Enter a monthly amount greater than ₹0 with up to two decimal places.","₹0 से अधिक मासिक राशि दर्ज करें, अधिकतम दो दशमलव अंकों के साथ।"));
        return;
      }
      if (!values) setValues(allocate(amount));
      setError("");
      setStep(2);
      return;
    }
    if (entered.includes(null) || !allocated) {
      setError(t("Enter a valid amount for every category and allocate more than ₹0 in total.","हर श्रेणी में मान्य राशि भरें और कुल ₹0 से अधिक रखें।"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await save(Object.fromEntries(categories.map((category,index) => [category,entered[index]])));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="budget-dialog" aria-labelledby="budget-title" onCancel={event => {event.preventDefault(); if (!busy) (skip || close)();}}>
    {!limits && <p className="step-label">{t(`Step ${step} of 2`, `चरण ${step} / 2`)}</p>}
    <h2 id="budget-title">{step === 1 ? t("Set your monthly budget","अपना मासिक बजट तय करें") : t("Category limits","श्रेणी की सीमाएँ")}</h2>
    <form onSubmit={submit}>
      {step === 1 ? <>
        <p>{t("How much do you plan to spend this month?","इस महीने आप कितना खर्च करना चाहते हैं?")}</p>
        <label>{t("Monthly spending limit (₹)","मासिक खर्च सीमा (₹)")}<input required autoFocus inputMode="decimal" placeholder="25000" value={target} onChange={event => {setTarget(event.target.value);setValues(null);}}/></label>
      </> : <>
        {!limits && <p>{t("These starting limits are a template. Adjust them to fit your expenses.","ये शुरुआती सीमाएँ एक नमूना हैं। इन्हें अपने खर्च के हिसाब से बदलें।")}</p>}
        <div className="allocation-fields">{categories.map((category,index) => <label key={category}>{hi ? hiCategories[index] : category}
          <input required inputMode="decimal" disabled={busy} value={values[index]} onChange={event => setValues(current => current.map((value,i) => i === index ? event.target.value : value))}/>
        </label>)}</div>
        <div className="allocation-total" aria-live="polite"><span>{t("New monthly budget","नया मासिक बजट")} <strong>{money(allocated)}</strong></span>
          <small>{difference === 0 ? t("Matches your starting limit","शुरुआती सीमा के बराबर") : `${money(Math.abs(difference))} ${difference > 0 ? t("below your starting limit","शुरुआती सीमा से कम") : t("above your starting limit","शुरुआती सीमा से अधिक")}`}</small>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="budget-actions">
        {step === 2 && !limits && <button type="button" disabled={busy} onClick={() => {setError(""); setStep(1);}}>{t("Back","वापस")}</button>}
        <button type="button" disabled={busy} onClick={skip || close}>{skip ? t("Set up later","बाद में सेट करें") : t("Cancel","रद्द करें")}</button>
        <button className="primary" disabled={busy}>{step === 1 ? t("Continue","आगे बढ़ें") : busy ? t("Saving…","सहेज रहे हैं…") : t("Save budget","बजट सहेजें")}</button>
      </div>
    </form>
  </dialog>;
}
