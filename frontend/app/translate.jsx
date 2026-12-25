"use client";
import {useEffect,useState} from "react";
import {api} from "./ui";

export const languages={"en-IN":"English","hi-IN":"हिन्दी","te-IN":"తెలుగు","ta-IN":"தமிழ்","mr-IN":"मराठी","bn-IN":"বাংলা"};

export function TranslateText({text,source="en-IN",target=source,t,original=true}){
  const [selection,setSelection]=useState(target);
  const [response,setResponse]=useState(null);
  useEffect(()=>setSelection(target),[target]);
  useEffect(()=>{
    if(selection===source||!text)return;
    let cancelled=false;
    api("translate",{text,source_language:source,target_language:selection})
      .then(value=>{if(!cancelled)setResponse({selection,text,source,value})})
      .catch(()=>{if(!cancelled)setResponse({selection,text,source,value:{mode:"fallback"}})});
    return ()=>{cancelled=true};
  },[selection,source,text]);
  if(!text)return null;
  const same=selection===source;
  const result=response?.selection===selection&&response.text===text&&response.source===source?response.value:null;
  const translated=!same&&result?.mode==="live";
  return <div className="translation">
    <select aria-label={t("Translate text","टेक्स्ट का अनुवाद")} value={selection} onChange={e=>setSelection(e.target.value)}>
      {Object.entries(languages).map(([code,name])=><option value={code} key={code}>{name}</option>)}
    </select>
    {(translated||original)&&<p lang={translated?selection:source}>{translated?result.text:text}</p>}
    {!same&&!translated&&<small role="status">{result?t("Translation unavailable. Original retained.","अनुवाद उपलब्ध नहीं है। मूल टेक्स्ट रखा गया है।"):t("Translating…","अनुवाद हो रहा है…")}</small>}
  </div>;
}
