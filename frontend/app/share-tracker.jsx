"use client";

import {useEffect,useRef,useState} from "react";
import {api,money} from "./ui";
import {languages} from "./translate";
import ProtectedAudio from "./protected-audio";
import {changeSettlement} from "./share-state.mjs";

const templates={
  "en-IN":"Hi {{FRIEND}}, could you send your share of {{AMOUNT}} when you get a chance? Thanks!",
  "hi-IN":"नमस्ते {{FRIEND}}, समय मिले तो कृपया अपना {{AMOUNT}} का हिस्सा भेज दें। धन्यवाद!",
};

function Reminder({share,mode,locale,t}){
  const [target,setTarget]=useState(locale);
  const [translated,setTranslated]=useState(null);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [audioFailed,setAudioFailed]=useState(false);
  const lock=useRef(false);
  const live=mode==="live";
  const language=live ? translated?.language || locale : target;
  const template=live ? translated?.text || templates[locale] : templates[language];
  const text=template.replace(/\{\{(FRIEND|AMOUNT)\}\}/g,(_,key)=>key==="FRIEND"?share.name:money(share.amount_paise));
  const message=share.upiUri ? text+"\n"+share.upiUri : text;
  useEffect(()=>()=>window.speechSynthesis?.cancel(),[]);

  async function translate(){
    if(lock.current) return;
    lock.current=true;
    setBusy(true);
    setNotice("");
    try {
      const result=await api("split/reminder/translate",{source_language:locale,target_language:target});
      setTranslated(result);
      if(result.mode!=="live") setNotice(t("Translation unavailable. Original retained.","अनुवाद उपलब्ध नहीं है। मूल संदेश रखा गया है।"));
    } catch {
      setTranslated(null);
      setNotice(t("Translation unavailable. Original retained.","अनुवाद उपलब्ध नहीं है। मूल संदेश रखा गया है।"));
    } finally {
      lock.current=false;
      setBusy(false);
    }
  }

  function speakLocally(){
    const engine=window.speechSynthesis;
    const voice=engine?.getVoices().find(item=>item.localService&&item.lang.toLowerCase().startsWith(language.slice(0,2)));
    if(!voice){
      setNotice(t("No device voice is installed for this language. You can still share the text.","इस भाषा की डिवाइस आवाज़ उपलब्ध नहीं है। आप टेक्स्ट साझा कर सकते हैं।"));
      return;
    }
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.lang=language;
    utterance.voice=voice;
    engine.cancel();
    engine.speak(utterance);
  }

  return <section className="voice-confirm">
    <label>{t("Reminder language","रिमाइंडर की भाषा")}
      <select value={target} disabled={busy} onChange={event=>{setTarget(event.target.value);setTranslated(null);setNotice("");setAudioFailed(false);}}>
        {Object.entries(languages).filter(([code])=>live||templates[code]).map(([code,name])=><option key={code} value={code}>{name}</option>)}
      </select>
    </label>
    {live&&target!==locale&&<button type="button" onClick={translate} disabled={busy}>{busy?"Translating…":"Translate with Sarvam"}</button>}
    <p className="multiline" lang={language}>{message}</p>
    {live&&<small>Translation sends a template to Sarvam. Listen sends the reminder text, including the name and amount, and uses shared credits.</small>}
    <div className="actions">
      <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(message);setNotice(t("Copied","कॉपी हुआ"));}catch{setNotice(t("Select and copy the message above.","ऊपर से संदेश कॉपी करें।"));}}}>{t("Copy","कॉपी करें")}</button>
      <a href={"https://wa.me/?text="+encodeURIComponent(message)} target="_blank" rel="noreferrer">{t("Open WhatsApp","WhatsApp खोलें")}</a>
      {live&&!audioFailed ? <ProtectedAudio key={language+text} src="/api/split/reminder/speech" body={{text,language}}
        buttonLabel={t("Listen","सुनें")} aria-label={t("Play reminder","रिमाइंडर सुनें")} controls preload="metadata"
        onError={()=>{setAudioFailed(true);setNotice(t("Sarvam voice unavailable. The reminder is ready to share.","Sarvam आवाज़ उपलब्ध नहीं है। संदेश साझा कर सकते हैं।"));}}/>
        : <button type="button" onClick={speakLocally}>{t("Listen with device voice","डिवाइस की आवाज़ में सुनें")}</button>}
    </div>
    {notice&&<small role="status">{notice}</small>}
  </section>;
}

export default function ShareTracker({splits,update,mode,locale,t}){
  const [draft,setDraft]=useState(null);
  const [error,setError]=useState("");
  const pending=splits.flatMap(split=>split.shares).filter(share=>!share.settledAt);
  async function settle(split,share){
    try {
      await update(items=>changeSettlement(items,split.id,share.id,share.settledAt,share.settledAt?null:new Date().toISOString()));
      setError("");
    } catch {
      setError(t("Could not save this change in your browser.","यह बदलाव ब्राउज़र में सहेजा नहीं जा सका।"));
    }
  }
  return <section className="card form-card">
    <h3>{t("Pending","बकाया")} · {money(pending.reduce((total,share)=>total+share.amount_paise,0))}</h3>
    {!splits.length&&<p>{t("Calculate a split and track friend shares here.","बिल बाँटें और दोस्तों के हिस्से यहाँ देखें।")}</p>}
    {splits.map(split=><section key={split.id} className="share-card">
      <h4>{split.label}</h4>
      {split.shares.map(share=>{
        const id=split.id+"/"+share.id;
        return <div key={share.id} className="voice-confirm">
          <div className="transaction"><strong>{share.name}</strong><b>{money(share.amount_paise)}</b></div>
          <div className="actions">
            {share.settledAt ? <><span>{t("Settled","चुकाया गया")}</span><button type="button" onClick={()=>settle(split,share)}>{t("Undo","वापस करें")}</button></>
              : <><button type="button" aria-expanded={draft===id} onClick={()=>setDraft(draft===id?null:id)}>{t("Draft reminder","रिमाइंडर बनाएँ")}</button><button type="button" onClick={()=>settle(split,share)}>{t("Mark settled","चुकाया गया मार्क करें")}</button></>}
          </div>
          {!share.settledAt&&draft===id&&<Reminder key={id+locale} share={share} mode={mode} locale={locale} t={t}/>}
        </div>;
      })}
    </section>)}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
