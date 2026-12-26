"use client";
import {useEffect,useRef,useState} from "react";
import {api,categories,hiCategories,decimal,Icon,money,localDay} from "./ui";
import Voice from "./voice";
import ShareTracker from "./share-tracker";
import {trackShares} from "./share-state.mjs";

function ExpenseFields({fields,field,day,setDay,note,setNote,hi,t}) {
  return <>
    <label>{t("Merchant or payee","व्यापारी या प्राप्तकर्ता")}<input required maxLength={100} value={fields.merchant} onChange={e=>field("merchant",e.target.value)}/></label>
    <div className="pair"><label>{t("Amount (₹)","राशि (₹)")}<input required type="number" min=".01" step=".01" value={fields.amount} onChange={e=>field("amount",e.target.value)}/></label><label>{t("Date","तारीख")}<input type="date" required max={localDay()} value={day} onChange={e=>setDay(e.target.value)}/></label></div>
    <label>{t("Category","श्रेणी")}<select value={fields.category} onChange={e=>field("category",e.target.value)}>{categories.map((category,index)=><option key={category} value={category}>{hi?hiCategories[index]:category}</option>)}</select></label>
    {setNote&&<label>{t("Note","नोट")}<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></label>}
  </>;
}

export function ExpenseDetail({row,hi,t,save,openAssistant,openSplit}) {
  const [editing,setEditing]=useState(false);
  return editing ? <ExpenseEditor row={row} hi={hi} t={t} save={save} close={()=>setEditing(false)}/> : <>
    <div className="expense-overview">
      <h3>{row.merchant}</h3><strong>{money(row.amount_paise)}</strong>
      <p>{hi ? hiCategories[categories.indexOf(row.category)] : row.category} · <time dateTime={row.date}>{new Date(row.date+"T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{dateStyle:"medium"})}</time></p>
      {row.note&&<p className="multiline">{row.note}</p>}
    </div>
    <div className="expense-detail-actions">
      <button className="primary" onClick={()=>setEditing(true)}>{t("Edit expense","खर्च बदलें")}</button>
      <button onClick={()=>openSplit(row.id)}><Icon name="split"/>{t("Split with UPI","UPI से बाँटें")}</button>
      <button onClick={()=>openAssistant(row)}><Icon name="spark"/>{t("Ask about this expense","इस खर्च के बारे में पूछें")}</button>
    </div>
  </>;
}

function ExpenseEditor({row,hi,t,save,close}) {
  const original=useRef(row).current;
  const [fields,setFields]=useState({merchant:row.merchant||"",amount:decimal(row.amount_paise),category:row.category});
  const [day,setDay]=useState(row.date);
  const [note,setNote]=useState(row.note||"");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const fieldsToSave=await api("ledger/entry",fields);
      await save(original,{...fieldsToSave,date:day,note:note.trim()});
      close();
    } catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }
  return <form className="expense-editor" onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>{t("Edit expense","खर्च बदलें")}</legend>
      <ExpenseFields fields={fields} field={(key,value)=>setFields(previous=>({...previous,[key]:value}))} day={day} setDay={setDay} note={note} setNote={setNote} hi={hi} t={t}/>
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button type="button" onClick={close}>{t("Cancel","रद्द करें")}</button><button className="primary">{t("Save changes","बदलाव सहेजें")}</button></div>
    </fieldset>
  </form>;
}

export function QuickLog({t,hi,close,save,mode,openAccess}) {
  const dialog=useRef(null);
  const [method,setMethod]=useState(null);
  const [text,setText]=useState("");
  const [fields,setFields]=useState({merchant:"",amount:"",category:"Food"});
  const [day,setDay]=useState(localDay);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [voice,setVoice]=useState(null);
  const [note,setNote]=useState("");
  const [source,setSource]=useState(null);
  useEffect(()=>{const el=dialog.current;el.showModal();return ()=>el.close()},[]);
  function field(key,value){setFields(prev=>({...prev,[key]:value}))}
  async function submit(e){
    e.preventDefault();setBusy(true);setError("");
    try{
      if(method==="sms"){const row=await api("ledger/parse-sms",{text});setFields({merchant:row.merchant,category:row.category,amount:decimal(row.amount_paise)});setSource("sms");setMethod("review")}
      else {const row=await api("ledger/entry",fields);await save({...row,note:note.trim(),id:crypto.randomUUID(),date:day});close()}
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  function choose(next) {
    setError("");setVoice(null);setNote("");setSource(null);
    setFields({merchant:"",amount:"",category:"Food"});
    setMethod(next);
  }
  return <dialog ref={dialog} className="expense-dialog" onCancel={event=>{event.preventDefault();if(!busy)close();}} aria-labelledby="log-heading"><div className="section-title"><h2 id="log-heading">{t("Log expense","खर्च जोड़ें")}</h2><button className="square" disabled={busy} aria-label={t("Close","बंद करें")} onClick={close}><Icon name="close"/></button></div>
    {!method&&<div className="log-methods">
      <Voice purpose="expense" t={t} mode={mode} openAccess={()=>{close();openAccess();}} onResult={result=>{
      setVoice(result);setSource("voice");setMethod("review");setError("");
      const expense=result.expense;
      setNote(expense?.note||"");
      setFields(expense?{merchant:expense.merchant,category:expense.category,amount:decimal(expense.amount_paise)}:{merchant:"",amount:"",category:"Food"});
      }}/>
      <button onClick={()=>choose("sms")}><Icon name="chat"/>{t("Paste bank SMS","बैंक SMS पेस्ट करें")}</button>
      <button onClick={()=>choose("manual")}><Icon name="plus"/>{t("Enter manually","खुद दर्ज करें")}</button>
    </div>}
    {method&&<form onSubmit={submit}>{method==="sms"?<label>{t("Paste UPI / bank SMS","UPI / बैंक SMS पेस्ट करें")}<textarea autoFocus required maxLength={4000} rows={5} value={text} placeholder="INR 245.50 debited to Swiggy via UPI…" onChange={e=>setText(e.target.value)}/></label>:<>
    {source==="sms"&&<p className="voice-confirm">{t("Review the expense from your SMS before saving.","सहेजने से पहले SMS से मिले खर्च की जाँच करें।")}</p>}
    {voice&&<section className="voice-confirm"><strong>{voice.mode==="sample"?t("Sample voice (Saaras v4 → Sarvam 105B)","नमूना आवाज़ (Saaras v4 → Sarvam 105B)"):t("Review voice entry","आवाज़ से दर्ज खर्च जाँचें")}</strong><p>{voice.transcript}</p>{!voice.expense&&<small>{t("Enter the expense details from the transcript.","ट्रांसक्रिप्ट से खर्च का विवरण भरें।")}</small>}</section>}
    <ExpenseFields fields={fields} field={field} day={day} setDay={setDay} note={note} setNote={voice?setNote:null} hi={hi} t={t}/></>}
    {error&&<p role="alert">{error}</p>}<div className="actions"><button type="button" disabled={busy} onClick={()=>choose(null)}>{t("Back","वापस")}</button><button className="primary" disabled={busy}>{method==="sms"?t("Review expense","खर्च जाँचें"):t("Save expense","खर्च सहेजें")}<Icon name="arrow" size={16}/></button></div></form>}
  </dialog>
}
export function Split({entries,t,initialExpense="",splits,updateSplits,mode,locale}){
  const [view,setView]=useState(()=>splits.some(split=>split.expenseId===initialExpense)?"tracked":"calculate");
  const [payer,setPayer]=useState("");
  const tracking=useRef(false);
  const [id,setId]=useState(initialExpense);
  const [custom,setCustom]=useState(false);
  const [people,setPeople]=useState([{name:"",amount:""},{name:"",amount:""}]);
  const [result,setResult]=useState(null);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  const current=entries.find(e=>e.id===id);
  function update(i,key,value){setPeople(people.map((p,j)=>i===j?{...p,[key]:value}:p))}
  function clear(){setResult(null);setPayer("");setStatus("");setCopied(false)}
  async function calculate(e){
    e.preventDefault();clear();setBusy(true);
    const fields=new FormData(e.currentTarget);
    const vpa=fields.get("vpa").trim();
    const name=fields.get("payee").trim();
    if(Boolean(vpa)!==Boolean(name)){setStatus(t("Enter both the payee name and UPI ID.","प्राप्तकर्ता का नाम और UPI ID दोनों भरें।"));setBusy(false);return}
    try{const calculated=await api("split/calculate",{...(current?{amount_paise:current.amount_paise}:{amount:fields.get("total")}),names:people.map(p=>p.name),shares:custom?people.map(p=>p.amount):null,payee:vpa?{vpa,name}:null});setResult({...calculated,draftId:crypto.randomUUID()})}
    catch(err){setStatus(err.message)}finally{setBusy(false)}
  }
  const shareText=result&&[(current?.merchant||t("Bill split","बिल विभाजन"))+" · "+money(result.total_paise),...result.people.map(p=>p.name+" — "+money(p.amount_paise)+(p.upi?"\n"+p.upi.uri:""))].join("\n");
  async function track(){
    if(tracking.current||!result||payer==="") return;
    tracking.current=true;
    setBusy(true);
    try {
      await updateSplits(splits=>trackShares(splits,{
        id:result.draftId, expenseId:current?.id||null, label:current?.merchant||t("Custom bill","नया बिल"),
        people:result.people, payer:Number(payer),
      }));
      setView("tracked");
    } catch {
      setStatus(t("Could not save shares in this browser.","इस ब्राउज़र में हिस्से सहेजे नहीं जा सके।"));
    } finally {
      tracking.current=false;
      setBusy(false);
    }
  }
  const alreadyTracked=splits.some(split=>split.id===result?.draftId||(current&&split.expenseId===current.id));
  return <><div className="segments" aria-label={t("UPI Split","UPI बाँटें")}>
    <button type="button" aria-pressed={view==="calculate"} onClick={()=>setView("calculate")}>{t("Split a bill","बिल बाँटें")}</button>
    <button type="button" aria-pressed={view==="tracked"} onClick={()=>setView("tracked")}>{t("Who owes me","मुझे कौन देगा")}</button>
  </div>
  <div hidden={view!=="calculate"}><div className={result ? "bento-grid tool-grid" : "single-tool"}><form className="card form-card split-form" onChange={clear} onSubmit={calculate}><fieldset disabled={busy}><h2>{t("Bill details","बिल विवरण")}</h2>
    <div className="pair bill-source"><label>{t("Expense","खर्च")}<select value={id} onChange={e=>setId(e.target.value)}><option value="">{t("Custom bill","नया बिल")}</option>{entries.slice().reverse().map(row=><option value={row.id} key={row.id}>{row.merchant} · {money(row.amount_paise)} · {row.date}</option>)}</select></label>
    {!current&&<label>{t("Bill total (₹)","बिल की राशि (₹)")}<input required type="number" name="total" min=".01" step=".01" placeholder="0.00"/></label>}</div>
    <label>{t("Split method","बाँटने का तरीका")}</label><div className="segments">{[false,true].map(mode=><button key={String(mode)} type="button" aria-pressed={mode===custom} onClick={()=>{clear();setCustom(mode)}}>{mode?t("Custom shares","अलग हिस्से"):t("Even split","बराबर हिस्से")}</button>)}</div>
    <div className="split-people">{people.map((p,i)=><div className="person-row" key={i}><input required aria-label={t("Person","व्यक्ति")+" "+(i+1)} placeholder={t("Person","व्यक्ति")+" "+(i+1)} value={p.name} maxLength={100} onChange={e=>update(i,"name",e.target.value)}/>{custom&&<input required type="number" min="0" step=".01" aria-label={t("Share in rupees","हिस्सा रुपये में")+" "+(i+1)} placeholder="₹" value={p.amount} onChange={e=>update(i,"amount",e.target.value)}/>}
    {people.length>2&&<button type="button" aria-label={t("Remove person","व्यक्ति हटाएँ")+" "+(i+1)} onClick={()=>{clear();setPeople(people.filter((_,j)=>j!==i))}}>×</button>}</div>)}</div>
    <details className="upi-fields"><summary>{t("Add UPI payment details (optional)","UPI भुगतान विवरण जोड़ें (वैकल्पिक)")}</summary><div className="pair">
      <label>{t("Payee name","प्राप्तकर्ता का नाम")}<input name="payee" maxLength={100} autoComplete="off"/></label>
      <label>{t("Payee UPI ID","प्राप्तकर्ता की UPI ID")}<input name="vpa" maxLength={100} placeholder="name@bank" autoComplete="off"/></label>
    </div></details>
    <div className="actions"><button type="button" disabled={people.length>=50} onClick={()=>{clear();setPeople([...people,{name:"",amount:""}])}}><Icon name="plus"/>{t("Add person","व्यक्ति जोड़ें")}</button><button className="primary">{t("Calculate shares","हिस्से निकालें")}</button></div>
    {!result&&status&&<p role="alert">{status}</p>}</fieldset></form>
    {result&&<section className="card form-card split-result" aria-live="polite"><div className="card-heading"><span className="iconbox blue"><Icon name="split"/></span><h2>{t("Per-person breakdown","प्रति व्यक्ति हिस्सा")}</h2><strong className="pill blue">{money(result.total_paise)}</strong></div><div className="share-grid">{result.people.map(p=><div className="share-card" key={p.name}><div className="transaction"><strong>{p.name}</strong><b>{money(p.amount_paise)}</b></div>{p.upi&&<div className="upi-payment"><img src={p.upi.qr} alt={t("UPI QR for ","UPI QR · ")+p.name+" · "+money(p.amount_paise)} width="144" height="144"/><a href={p.upi.uri}>{t("Open in UPI app","UPI ऐप में खोलें")}</a></div>}</div>)}</div>
    {alreadyTracked ? <button type="button" onClick={()=>setView("tracked")}>{t("View tracked shares","सहेजे हुए हिस्से देखें")}</button>
      : <fieldset disabled={busy}><label>{t("I paid the bill. My share is","मैंने बिल चुकाया। मेरा हिस्सा है")}
        <select value={payer} onChange={event=>setPayer(event.target.value)}><option value="">{t("Choose yourself","अपना नाम चुनें")}</option>
          {result.people.map((person,index)=><option key={person.name} value={index}>{person.name} · {money(person.amount_paise)}</option>)}
        </select>
      </label><button type="button" className="primary" disabled={payer===""||!result.people.some((person,index)=>index!==Number(payer)&&person.amount_paise>0)} onClick={track}>{t("Track these shares","इन हिस्सों को सहेजें")}</button></fieldset>}
    <button onClick={async()=>{try{await navigator.clipboard.writeText(shareText);setCopied(true)}catch{setStatus(shareText)}}}>{copied?t("Copied","कॉपी हुआ"):t("Copy for WhatsApp / UPI","WhatsApp / UPI के लिए कॉपी करें")}</button>{status&&<p className="multiline" role="status">{status}</p>}</section>}</div></div>
    {view==="tracked"&&<ShareTracker splits={splits} update={updateSplits} mode={mode} locale={locale} t={t}/>}
  </>;
}
