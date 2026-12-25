"use client";
import {useEffect,useRef,useState} from "react";
import {api,Icon,money,localDay} from "./ui";
import ProtectedAudio from "./protected-audio";
import Voice from "./voice";
import {TranslateText} from "./translate";

const personas = {
  CFO: ["wallet","Clear numbers, practical next steps.","Today's budget is ready. Ask about spending, savings, or shifting a category.","बजट तैयार है। खर्च, बचत या किसी category के बारे में पूछें।"],
  Bestie: ["chat","A friendly check-in on your money.","Hey! Want to make a little more room in your budget?","दोस्त, आज के बजट में थोड़ी जगह बनाएँ?"],
  Roast: ["spark","A blunt look at where it went.","Your wallet called. Want to see what it’s complaining about?","आपके wallet की शिकायत आई है। सुनना चाहेंगे?"],
};

function Speech({result,language,t,autoplay=false}){
  const audio=useRef(null);
  const [failed,setFailed]=useState(false);
  const [trace,setTrace]=useState(null);
  const [status,setStatus]=useState("");
  const [playing,setPlaying]=useState(false);
  const [loading,setLoading]=useState(false);
  const path=result.speech_id?"assistant/speech/"+result.speech_id:null;
  useEffect(()=>{
    if(autoplay && audio.current) audio.current.play().catch(()=>{});
    return ()=>window.speechSynthesis?.cancel();
  },[autoplay,path]);
  useEffect(()=>{
    if(!path||(!loading&&!playing&&!audio.current?.played.length&&!failed)) return;
    let cancelled=false;
    async function refresh(){
      try{
        const data=await api(path+"/trace");
        if(!cancelled)setTrace(data);
      }catch{}
    }
    refresh();
    const timer=loading||playing?setInterval(refresh,800):null;
    return ()=>{cancelled=true;if(timer!==null)clearInterval(timer)};
  },[path,loading,playing,failed]);
  function localSpeech(){
    const engine=window.speechSynthesis;
    const voice=engine?.getVoices().find(option=>option.localService&&option.lang.toLowerCase()===language.toLowerCase())
      || engine?.getVoices().find(option=>option.localService&&option.lang.startsWith(language.slice(0,2)));
    if(!voice){setStatus(t("No offline voice for this language is installed. The transcript is above.","इस भाषा की ऑफ़लाइन आवाज़ उपलब्ध नहीं है। टेक्स्ट ऊपर है।"));return}
    const utterance=new SpeechSynthesisUtterance(result.speech_text);
    utterance.voice=voice;utterance.lang=language;
    utterance.rate=result.delivery.pace;utterance.pitch=1+result.delivery.pitch;
    utterance.volume=Math.min(1,result.delivery.loudness);
    engine.cancel();engine.speak(utterance);setStatus("");
  }
  return <div className="assistant-speech">
    {path&&!failed?<ProtectedAudio key={path} autoplay={autoplay} playerRef={audio} aria-label={t("Play response","जवाब सुनें")} controls preload="none" src={"/api/"+path} onLoadStart={()=>setLoading(true)} onWaiting={()=>setLoading(true)} onCanPlay={()=>setLoading(false)} onPlaying={()=>{setLoading(false);setPlaying(true)}} onPause={()=>{setPlaying(false);setLoading(false)}} onEnded={()=>setPlaying(false)} onError={()=>{setLoading(false);setPlaying(false);setFailed(true)}}/>:<button type="button" onClick={localSpeech}><Icon name="play" size={14}/>{t("Play with device voice","डिवाइस की आवाज़ में सुनें")}</button>}
    {status&&<p role="status">{status}</p>}
    <div className="stat-pills"><span className="pill blue" role="status">{loading?t("Buffering","लोड हो रहा है"):playing?t("Playing","चल रहा है"):t("Ready","तैयार")}</span><span className="pill blue">LLM {result.llm_ms==null?"—":result.llm_ms+" ms"}</span><span className="pill blue">TTS first byte {trace?.ttfb_ms==null?"—":trace.ttfb_ms+" ms"}</span></div>
    <details><summary>Under the Hood</summary><pre>{JSON.stringify({mode:result.mode,delivery:result.delivery,llm_ms:result.llm_ms??null,tts_ttfb_ms:trace?.ttfb_ms??null,status:trace?.status??(path?"ready":"device_voice"),total_ms:trace?.total_ms??null},null,2)}</pre></details>
  </div>;
}

export default function Assistant({personality,language,target,snapshot,summary,onPersonality,onAction,approve,t}){
  const [message,setMessage]=useState("");
  const [items,setItems]=useState([]);
  const [brief,setBrief]=useState(null);
  const [preview,setPreview]=useState(null);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const lock=useRef(false);
  const context={ledger_snapshot:snapshot,personality:personality.toLowerCase(),language};
  const [previewError,setPreviewError]=useState("");
  useEffect(()=>{
    let active=true;
    setBrief(null);setPreview(null);setPreviewError("");
    api("assistant/briefing?preview=true&day="+localDay(),{ledger_snapshot:snapshot,personality:personality.toLowerCase(),language})
      .then(result=>{if(active)setPreview(result)})
      .catch(()=>{if(active)setPreviewError(t("Briefing preview unavailable.","सार की झलक उपलब्ध नहीं है।"))});
    return ()=>{active=false};
  },[personality,language,snapshot]);
  async function request(task,work){
    if(lock.current) return;
    lock.current=true;setBusy(task);setError("");
    try{await work()}catch(err){setError(err.message)}
    finally{lock.current=false;setBusy("")}
  }
  async function send(value){
    const question=value.trim();
    if(!question)return;
    await request("chat",async()=>{
      const answer=await api("assistant/chat?day="+localDay(),{...context,message:question});
      if(answer.ui_action) onAction(answer.ui_action);
      setItems(previous=>[...previous,{id:crypto.randomUUID(),question,answer,language}]);
      setMessage("");
    });
  }
  const mark=(id,status)=>setItems(previous=>previous.map(item=>item.id===id?{...item,status}:item));
  const stats=brief?.result.stats||preview?.stats;
  return <><h1>{t("Assistant","सहायक")}</h1><div className="bento-grid assistant-grid"><div className="bento-stack">
    <section className="card form-card"><h2>{t("Personality","व्यक्तित्व")}</h2><div className="persona-list">{Object.entries(personas).map(([name,[icon,description]])=><button type="button" className="persona" key={name} aria-pressed={personality===name} disabled={Boolean(busy)} onClick={()=>onPersonality(name)}><span className="iconbox violet"><Icon name={icon}/></span><span><strong>{name}</strong><small>{description}</small></span></button>)}</div></section>
    <section className="card briefing"><div className="card-heading"><span className="iconbox violet"><Icon name="spark"/></span><h2>{t("Daily briefing","दैनिक सार")}</h2></div>
      <dl className="briefing-stats">
        <div><dt>{t("Budget left","बजट शेष")}</dt><dd>{money(summary.left)}</dd></div>
        <div><dt>{t("Top category","सबसे बड़ा खर्च")}</dt><dd>{stats?.top_category||"—"}</dd></div>
        <div><dt>{t("X-Ray saved","एक्स-रे से बचत")}</dt><dd className="pill green">{money(summary.saved)}</dd></div>
      </dl>
      {brief?<div aria-live="polite">{brief.result.heading&&<strong>{brief.result.heading}</strong>}<TranslateText text={brief.result.reply_text} source={brief.language} target={target||brief.language} t={t}/></div>:<p aria-live="polite">{preview?.reply_text||previewError||t("Loading briefing preview…","सार लोड हो रहा है…")}</p>}
      <p><button className="primary" disabled={Boolean(busy)} onClick={()=>request("briefing",async()=>{
        const result=await api("assistant/briefing?day="+localDay(),context);
        setBrief({result,language,id:crypto.randomUUID()});
      })}><Icon name="play" size={15}/>{busy==="briefing"?t("Preparing briefing…","सार बना रहे हैं…"):t("Play Daily Briefing","दैनिक सार सुनें")}</button></p>
      {brief&&<Speech key={brief.id} result={brief.result} language={brief.language} t={t} autoplay/>}
    </section>
    </div><section className="card form-card assistant-chat"><div className="card-heading"><span className="iconbox blue"><Icon name="chat"/></span><h2>{t("Chat with","बात करें")} {personality}</h2></div>
      <p className="chat-reply">{t(personas[personality][2],personas[personality][3])}</p>
      <div className="prompt-chips">{["Shift ₹500 from Shopping to Food","Roast my spending","Switch to Hindi"].map(prompt=><button key={prompt} type="button" disabled={Boolean(busy)} onClick={()=>send(prompt)}>{prompt}</button>)}</div>
      <div className="chat-thread" aria-live="polite">{items.map(({id,question,answer,language,status})=>{
        const action=answer.proposed_action;
        return <article key={id}><p className="chat-question">{question}</p><div className="chat-reply">{answer.ui_action?<p>{answer.reply_text}</p>:<TranslateText text={answer.reply_text} source={language} target={target||language} t={t}/>}
          {action&&<div className="voice-confirm"><strong>{action.type==="shift_budget"
            ?t("Shift budget","बजट स्थानांतरित करें")+": "+action.from_category+" → "+action.to_category+" · "+money(action.amount_paise)
            :t("Update budget","बजट बदलें")+": "+action.category+" · "+money(action.new_limit_paise)}</strong>
            {status?<p>{status==="approved"?t("Approved","स्वीकृत"):t("Dismissed","हटाया गया")}</p>:<div className="review-actions">
              <button className="primary" disabled={Boolean(busy)} onClick={()=>request(id,async()=>{await approve(answer);mark(id,"approved")})}>{t("Approve","स्वीकारें")}</button>
              <button disabled={Boolean(busy)} onClick={()=>mark(id,"dismissed")}>{t("Dismiss","हटाएँ")}</button></div>}</div>}
          {!answer.ui_action&&<Speech result={answer} language={language} t={t}/>}</div></article>;
      })}</div>
      <form className="chat" onSubmit={event=>{event.preventDefault();send(message)}}><input required maxLength={1500} disabled={Boolean(busy)} aria-label={t("Budget chat","बजट चैट")} value={message} onChange={e=>setMessage(e.target.value)} placeholder={t("Ask about your budget…","अपने बजट के बारे में पूछें…")}/><button className="primary" disabled={Boolean(busy)||!message.trim()}>{busy==="chat"?t("Sending…","भेज रहे हैं…"):t("Send","भेजें")}</button></form>
      <Voice purpose="assistant" t={t} disabled={Boolean(busy)} onResult={result=>setMessage(result.transcript)}/>
      {error&&<p role="alert">{error}</p>}
    </section></div></>;
}
