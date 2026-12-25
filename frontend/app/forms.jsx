"use client";
import {useEffect,useRef,useState} from "react";
import {api,categories,hiCategories,decimal,Icon,money,localDay} from "./ui";
import Voice from "./voice";

export function QuickLog({t,hi,close,save}) {
  const dialog=useRef(null);
  const [sms,setSms]=useState(true);
  const [text,setText]=useState("");
  const [fields,setFields]=useState({merchant:"",amount:"",category:"Food"});
  const [day,setDay]=useState(localDay);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [voice,setVoice]=useState(null);
  const [note,setNote]=useState("");
  useEffect(()=>{const el=dialog.current;el.showModal();return ()=>el.close()},[]);
  function field(key,value){setFields(prev=>({...prev,[key]:value}))}
  async function submit(e){
    e.preventDefault();setBusy(true);setError("");
    try{
      if(sms){const row=await api("ledger/parse-sms",{text});setFields({...row,amount:decimal(row.amount_paise)});setVoice(null);setNote("");setSms(false)}
      else {const row=await api("ledger/entry",fields);await save({...row,note:note.trim(),id:crypto.randomUUID(),date:day});close()}
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="log-heading"><div className="section-title"><h2 id="log-heading">{t("Quick log","खर्च जोड़ें")}</h2><button className="square" aria-label={t("Close","बंद करें")} onClick={close}><Icon name="close"/></button></div>
    <Voice purpose="expense" t={t} disabled={busy} onResult={result=>{
      setVoice(result);setSms(false);setError("");
      const expense=result.expense;
      setNote(expense?.note||"");
      setFields(expense?{merchant:expense.merchant,category:expense.category,amount:decimal(expense.amount_paise)}:{merchant:"",amount:"",category:"Food"});
    }}/>
    <div className="segments">{[true,false].map(mode=><button key={String(mode)} aria-pressed={mode===sms} onClick={()=>{setSms(mode);setError("")}}>{mode?t("Paste SMS","SMS पेस्ट करें"):t("Manual entry","खुद दर्ज करें")}</button>)}</div>
    <form onSubmit={submit}>{sms?<label>{t("Paste UPI / bank SMS","UPI / बैंक SMS पेस्ट करें")}<textarea required maxLength={4000} rows={5} value={text} placeholder="INR 245.50 debited to Swiggy via UPI…" onChange={e=>setText(e.target.value)}/></label>:<>
    {voice&&<section className="voice-confirm"><strong>{voice.mode==="sample"?t("Sample · review expense","नमूना · खर्च जाँचें"):t("Review voice entry","आवाज़ से दर्ज खर्च जाँचें")}</strong><p>{voice.transcript}</p>{!voice.expense&&<small>{t("Enter the expense details from the transcript.","ट्रांसक्रिप्ट से खर्च का विवरण भरें।")}</small>}</section>}
    <label>{t("Merchant or payee","व्यापारी या प्राप्तकर्ता")}<input required maxLength={100} value={fields.merchant} onChange={e=>field("merchant",e.target.value)}/></label>
    <div className="pair"><label>{t("Amount (₹)","राशि (₹)")}<input required type="number" min=".01" step=".01" value={fields.amount} onChange={e=>field("amount",e.target.value)}/></label><label>{t("Date","तारीख")}<input type="date" required max={localDay()} value={day} onChange={e=>setDay(e.target.value)}/></label></div>
    <label>{t("Category","श्रेणी")}<select value={fields.category} onChange={e=>field("category",e.target.value)}>{categories.map((c,i)=><option key={c} value={c}>{hi?hiCategories[i]:c}</option>)}</select></label>
    {voice&&<label>{t("Note","नोट")}<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></label>}</>}
    {error&&<p role="alert">{error}</p>}<div className="actions"><button className="primary" disabled={busy}>{sms?t("Review expense","खर्च जाँचें"):t("Save expense","खर्च सहेजें")}<Icon name="arrow" size={16}/></button></div></form></dialog>
}
export function Split({entries,t}){
  const [id,setId]=useState("");
  const [custom,setCustom]=useState(false);
  const [people,setPeople]=useState([{name:"",amount:""},{name:"",amount:""}]);
  const [result,setResult]=useState(null);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  const current=entries.find(e=>e.id===id);
  function update(i,key,value){setPeople(people.map((p,j)=>i===j?{...p,[key]:value}:p))}
  function clear(){setResult(null);setStatus("");setCopied(false)}
  async function calculate(e){
    e.preventDefault();clear();setBusy(true);
    const fields=new FormData(e.currentTarget);
    const vpa=fields.get("vpa").trim();
    const name=fields.get("payee").trim();
    if(Boolean(vpa)!==Boolean(name)){setStatus(t("Enter both the payee name and UPI ID.","प्राप्तकर्ता का नाम और UPI ID दोनों भरें।"));setBusy(false);return}
    try{setResult(await api("split/calculate",{...(current?{amount_paise:current.amount_paise}:{amount:fields.get("total")}),names:people.map(p=>p.name),shares:custom?people.map(p=>p.amount):null,payee:vpa?{vpa,name}:null}))}
    catch(err){setStatus(err.message)}finally{setBusy(false)}
  }
  const shareText=result&&[(current?.merchant||t("Bill split","बिल विभाजन"))+" · "+money(result.total_paise),...result.people.map(p=>p.name+" — "+money(p.amount_paise)+(p.upi?"\n"+p.upi.uri:""))].join("\n");
  return <><h1>{t("Split a bill","बिल बाँटें")}</h1><div className="bento-grid tool-grid"><form className="card form-card split-form" onChange={clear} onSubmit={calculate}><fieldset disabled={busy}><h2>{t("Bill details","बिल विवरण")}</h2>
    <div className="pair bill-source"><label>{t("Expense","खर्च")}<select value={id} onChange={e=>setId(e.target.value)}><option value="">{t("Custom bill","नया बिल")}</option>{entries.slice().reverse().map(row=><option value={row.id} key={row.id}>{row.merchant} · {money(row.amount_paise)} · {row.date}</option>)}</select></label>
    {!current&&<label>{t("Bill total (₹)","बिल की राशि (₹)")}<input required type="number" name="total" min=".01" step=".01" placeholder="0.00"/></label>}</div>
    <label>{t("Split method","बाँटने का तरीका")}</label><div className="segments">{[false,true].map(mode=><button key={String(mode)} type="button" aria-pressed={mode===custom} onClick={()=>{clear();setCustom(mode)}}>{mode?t("Custom shares","अलग हिस्से"):t("Even split","बराबर हिस्से")}</button>)}</div>
    <div className="split-people">{people.map((p,i)=><div className="person-row" key={i}><input required aria-label={t("Person","व्यक्ति")+" "+(i+1)} placeholder={t("Person","व्यक्ति")+" "+(i+1)} value={p.name} maxLength={100} onChange={e=>update(i,"name",e.target.value)}/>{custom&&<input required type="number" min="0" step=".01" aria-label={t("Share in rupees","हिस्सा रुपये में")+" "+(i+1)} placeholder="₹" value={p.amount} onChange={e=>update(i,"amount",e.target.value)}/>}
    {people.length>2&&<button type="button" aria-label={t("Remove person","व्यक्ति हटाएँ")+" "+(i+1)} onClick={()=>{clear();setPeople(people.filter((_,j)=>j!==i))}}>×</button>}</div>)}</div>
    <fieldset className="upi-fields"><legend>{t("UPI payment details (optional)","UPI भुगतान का विवरण (वैकल्पिक)")}</legend><div className="pair">
      <label>{t("Payee name","प्राप्तकर्ता का नाम")}<input name="payee" maxLength={100} autoComplete="off"/></label>
      <label>{t("Payee UPI ID","प्राप्तकर्ता की UPI ID")}<input name="vpa" maxLength={100} placeholder="name@bank" autoComplete="off"/></label>
    </div></fieldset>
    <div className="actions"><button type="button" disabled={people.length>=50} onClick={()=>{clear();setPeople([...people,{name:"",amount:""}])}}><Icon name="plus"/>{t("Add person","व्यक्ति जोड़ें")}</button><button className="primary">{t("Calculate","गणना करें")}</button></div></fieldset></form>
    <section className="card form-card split-result"><div className="card-heading"><span className="iconbox blue"><Icon name="split"/></span><h2>{t("Per-person breakdown","प्रति व्यक्ति हिस्सा")}</h2>{result&&<strong className="pill blue">{money(result.total_paise)}</strong>}</div>{result?<><div className="share-grid">{result.people.map(p=><div className="share-card" key={p.name}><div className="transaction"><strong>{p.name}</strong><b>{money(p.amount_paise)}</b></div>{p.upi&&<div className="upi-payment"><img src={p.upi.qr} alt={t("UPI QR for ","UPI QR · ")+p.name+" · "+money(p.amount_paise)} width="144" height="144"/><a href={p.upi.uri}>{t("Open in UPI app","UPI ऐप में खोलें")}</a></div>}</div>)}</div><button onClick={async()=>{try{await navigator.clipboard.writeText(shareText);setCopied(true)}catch{setStatus(shareText)}}}>{copied?t("Copied","कॉपी हुआ"):t("Copy for WhatsApp / UPI","WhatsApp / UPI के लिए कॉपी करें")}</button></>:<p>{t("Enter the bill and names to see each person’s share.","हर व्यक्ति का हिस्सा देखने के लिए बिल और नाम दर्ज करें।")}</p>}{status&&<p className="multiline" role="status">{status}</p>}</section></div></>
}
