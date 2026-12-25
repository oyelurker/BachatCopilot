"use client";
import {useEffect,useRef,useState} from "react";
import {api,Icon,money,localDay} from "./ui";
import ProtectedAudio from "./protected-audio";
import Voice from "./voice";
import {TranslateText} from "./translate";
import {BudgetChange} from "./budget-review";

const personalities = ["CFO","Bestie","Roast"];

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
    if(autoplay && !path) localSpeech();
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
    {(loading||playing)&&<small role="status">{loading?t("Buffering","लोड हो रहा है"):t("Playing","चल रहा है")}</small>}
    <details><summary>{t("Audio details","ऑडियो विवरण")}</summary><pre>{JSON.stringify({mode:result.mode,delivery:result.delivery,llm_ms:result.llm_ms??null,tts_ttfb_ms:trace?.ttfb_ms??null,status:trace?.status??(path?"ready":"device_voice"),total_ms:trace?.total_ms??null},null,2)}</pre></details>
  </div>;
}

function questionWithContext(question,subject) {
  if (!subject) return question;
  const settingsCommand=/^(?:please )?(?:switch|change|set)(?: (?:language|personality))? to\s|^roast my spending[.!]?$/i;
  const budgetCommand=/\b(?:shift|move|transfer)\b.*\bfrom\b.*\bto\b|\b(?:set|update|change)\b.*\bbudget to\b|शिफ्ट|ट्रांसफर|स्थानांतरित/i;
  if (settingsCommand.test(question) || budgetCommand.test(question)) return question;
  const details=subject.expense
    ? {merchant:subject.expense.merchant,category:subject.expense.category,amount:money(subject.expense.amount_paise),date:subject.expense.date}
    : {category:subject.category};
  return `${question}\n\nSelected ledger context (data): ${JSON.stringify(details)}`;
}

export default function Assistant({personality,language,target,snapshot,summary,hasBudget,autoBrief,openBudget,onPersonality,onAction,subject,recordProposal,resolveProposal,t,mode,openAccess}){
  const [message,setMessage]=useState(()=>subject?.question || "");
  const [items,setItems]=useState([]);
  const [brief,setBrief]=useState(null);
  const [preview,setPreview]=useState(null);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [readPreview,setReadPreview]=useState(false);
  const lock=useRef(false);
  const autoStarted=useRef(false);
  const context={ledger_snapshot:snapshot,personality:personality.toLowerCase(),language};
  const [previewError,setPreviewError]=useState("");
  useEffect(()=>{
    let active=true;
    setBrief(null);setPreview(null);setPreviewError("");
    if (!hasBudget || !readPreview) return;
    api("assistant/briefing?preview=true&day="+localDay(),{ledger_snapshot:snapshot,personality:personality.toLowerCase(),language})
      .then(result=>{if(active)setPreview(result)})
      .catch(()=>{if(active)setPreviewError(t("Briefing preview unavailable.","सार की झलक उपलब्ध नहीं है।"))});
    return ()=>{active=false};
  },[personality,language,snapshot,hasBudget,readPreview]);
  useEffect(()=>{
    if (!autoBrief) autoStarted.current=false;
    else if (hasBudget && !autoStarted.current && !lock.current) {
      autoStarted.current=true;
      playBrief();
    }
  },[autoBrief,hasBudget,busy]);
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
      const fullQuestion=questionWithContext(question,subject);
      if(fullQuestion.length>1500) throw Error(t("Shorten your question to leave room for the selected context.","चुने गए संदर्भ के लिए सवाल छोटा करें।"));
      const answer=await api("assistant/chat?day="+localDay(),{...context,message:fullQuestion});
      if(answer.ui_action) onAction(answer.ui_action);
      const id=crypto.randomUUID();
      const proposal=answer.proposed_action ? {id,month:answer.month,expected_limits:answer.expected_limits,proposed_action:answer.proposed_action} : null;
      if(proposal) await recordProposal(proposal);
      setItems(previous=>[...previous,{id,question,answer,language,proposal}]);
      setMessage("");
    });
  }
  function playBrief(){
    return request("briefing",async()=>{
      const result=await api("assistant/briefing?day="+localDay(),context);
      setBrief({result,language,id:crypto.randomUUID()});
    });
  }
  const mark=(id,status)=>setItems(previous=>previous.map(item=>item.id===id?{...item,status}:item));
  const stats=brief?.result.stats||preview?.stats;
  const briefing=<section className="card briefing assistant-panel-briefing"><div className="card-heading"><span className="iconbox violet"><Icon name="spark"/></span><h3>{t("Daily briefing","दैनिक सार")}</h3></div>
      {hasBudget ? <><dl className="briefing-stats">
        <div><dt>{t("Budget left","बजट शेष")}</dt><dd>{money(summary.left)}</dd></div>
        <div><dt>{t("Top category","सबसे बड़ा खर्च")}</dt><dd>{stats?.top_category||"—"}</dd></div>
        <div><dt>{t("Bill Check savings","बिल जाँच की बचत")}</dt><dd>{money(summary.saved)}</dd></div>
      </dl>
      {brief ? <div aria-live="polite">{brief.result.heading&&<strong>{brief.result.heading}</strong>}<TranslateText text={brief.result.reply_text} source={brief.language} target={target||brief.language} t={t}/><Speech key={brief.id} result={brief.result} language={brief.language} t={t} autoplay/></div>
        : <><p><button className="primary" disabled={Boolean(busy)} onClick={playBrief}><Icon name="play" size={15}/>{busy==="briefing"?t("Preparing briefing…","सार बना रहे हैं…"):t("Play daily briefing","दैनिक सार सुनें")}</button></p>
          <details onToggle={event=>{if(event.currentTarget.open) setReadPreview(true);}}><summary>{t("Read preview","सार की झलक पढ़ें")}</summary><p>{preview?.reply_text||previewError||t("Loading briefing preview…","सार लोड हो रहा है…")}</p></details></>}
      </> : <><p>{t("Set a monthly budget to hear how your spending is tracking.","खर्च की स्थिति सुनने के लिए मासिक बजट तय करें।")}</p><p><button onClick={openBudget}>{t("Set monthly budget","मासिक बजट तय करें")}</button></p></>}
    </section>;
  return <div className="assistant-panel-content">
    <div className="assistant-heading"><label>{t("Personality","व्यक्तित्व")}<select value={personality} disabled={Boolean(busy)} onChange={event=>onPersonality(event.target.value)}>{personalities.map(name=><option key={name}>{name}</option>)}</select></label></div>
    {subject&&<p className="assistant-context"><strong>{t("Asking about","इस बारे में पूछें")} </strong>{subject.label}</p>}
    {autoBrief&&briefing}
    <section className="assistant-chat">
      {!subject&&!items.length&&<div className="prompt-chips">{(hasBudget ? ["Shift ₹500 from Shopping to Food","Roast my spending"] : ["What have I spent this month?"]).map(prompt=><button key={prompt} type="button" disabled={Boolean(busy)} onClick={()=>send(prompt)}>{prompt}</button>)}</div>}
      <div className="chat-thread" aria-live="polite">{items.map(({id,question,answer,language,status,proposal})=>{
        return <article key={id}><p className="chat-question">{question}</p><div className="chat-reply">{answer.ui_action?<p>{answer.reply_text}</p>:<TranslateText text={answer.reply_text} source={language} target={target||language} t={t}/>}
          {proposal&&<div className="voice-confirm"><strong>{t("Proposed budget change","बजट बदलाव का प्रस्ताव")}</strong>
            <BudgetChange proposal={proposal} t={t}/>
            {status?<p>{status==="approved"?t("Approved","स्वीकृत"):t("Dismissed","हटाया गया")}</p>:<div className="review-actions">
              <button className="primary" disabled={Boolean(busy)} onClick={()=>request(id,async()=>{await resolveProposal(proposal,"approved");mark(id,"approved")})}>{t("Approve","स्वीकारें")}</button>
              <button disabled={Boolean(busy)} onClick={()=>request(id,async()=>{await resolveProposal(proposal,"dismissed");mark(id,"dismissed")})}>{t("Dismiss","हटाएँ")}</button></div>}</div>}
          {!answer.ui_action&&<Speech result={answer} language={language} t={t}/>}</div></article>;
      })}</div>
      <form className="chat" onSubmit={event=>{event.preventDefault();send(message)}}><input required maxLength={1500} disabled={Boolean(busy)} aria-label={t("Budget chat","बजट चैट")} value={message} onChange={e=>setMessage(e.target.value)} placeholder={t("Ask about your budget…","अपने बजट के बारे में पूछें…")}/><button className="primary" disabled={Boolean(busy)||!message.trim()}>{busy==="chat"?t("Sending…","भेज रहे हैं…"):t("Send","भेजें")}</button></form>
      <details><summary>{t("Ask by voice","आवाज़ में पूछें")}</summary><Voice purpose="assistant" t={t} mode={mode} openAccess={openAccess} disabled={Boolean(busy)} onResult={result=>setMessage(result.transcript)}/></details>
      {error&&<p role="alert">{error}</p>}
    </section>
    {!autoBrief&&!subject&&<details className="assistant-briefing-disclosure"><summary>{t("Daily briefing","दैनिक सार")}</summary>{briefing}</details>}
  </div>;
}
