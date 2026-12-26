"use client";
import {useEffect,useRef,useState} from "react";
import {api} from "./ui";

export const languages={"en-IN":"English","hi-IN":"हिन्दी","te-IN":"తెలుగు","ta-IN":"தமிழ்","mr-IN":"मराठी","bn-IN":"বাংলা"};

export function TranslateText({text,source="en-IN",target=source,t,original=true}){
  const [selection,setSelection]=useState(target);
  const [response,setResponse]=useState(null);
  useEffect(()=>setSelection(target),[target]);
  const active=useRef(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>setSelection(target),[target]);
  async function translate(){
    if(active.current || selection===source || !text) return;
    active.current=true;
    setBusy(true);
    try {
      const value=await api("translate",{text,source_language:source,target_language:selection});
      setResponse({selection,text,source,value});
    } catch {
      setResponse({selection,text,source,value:{mode:"fallback"}});
    } finally {
      active.current=false;
      setBusy(false);
    }
  }
  if(!text)return null;
  const same=selection===source;
  const result=response?.selection===selection&&response.text===text&&response.source===source?response.value:null;
  const translated=!same&&result?.mode==="live";
  return <div className="translation">
    <select aria-label={t("Translate text","टेक्स्ट का अनुवाद")} value={selection} onChange={e=>setSelection(e.target.value)}>
      {Object.entries(languages).map(([code,name])=><option value={code} key={code}>{name}</option>)}
    </select>
    {!same&&<button type="button" disabled={busy} onClick={translate}>{t("Translate with Sarvam","Sarvam से अनुवाद करें")}</button>}
    {(translated||original||Boolean(result))&&<p lang={translated?selection:source}>{translated?result.text:text}</p>}
    {!same&&!translated&&<small role="status">{result?t("Translation unavailable. Original retained.","अनुवाद उपलब्ध नहीं है। मूल टेक्स्ट रखा गया है।"):busy?t("Translating…","अनुवाद हो रहा है…"):null}</small>}
  </div>;
}
