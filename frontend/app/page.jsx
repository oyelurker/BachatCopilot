"use client";
import {useState} from "react";
import AccessGate from "./access";
import {enter} from "./session";
import {Icon,money,colors,categoryIcons} from "./ui";
import {Trend} from "./dashboard";
import ledger from "../generated/ledger.json";
import "./entry.css";

const voices = {
  CFO: "Review the grip price and optional polish. The proposed payment is ₹804.",
  Bestie: "Let’s check those two charges together. You could keep ₹350 in your pocket.",
  Roast: "₹154 for a ₹54 grip? That’s a premium handshake. Check the quote."
};
const products = [
  ["Document AI","Reads the estimate."],["Sarvam 105B","Drafts a counter-offer."],
  ["Prism","Flags optional charges."],["Saaras","Transcribes voice entries."],
  ["Mayura","Translates explanations."],["Bulbul","Voices your briefing."]
];

function Preview() {
  const [voice,setVoice]=useState("CFO");
  const s=ledger.summary;
  return <div className="product-preview" aria-label="Interactive sample">
    <div className="sample-pace"><div className="sample-title"><Icon name="wallet"/> Spend pace <small>Sample ledger</small></div>
      <div className="sample-number">{money(Math.abs(s.left))}<small>{s.left<0?"over":"left"}</small></div>
      <p>of {money(s.budget)} budgeted</p><Trend s={s} t={en=>en}/></div>
    <div><div className="sample-title"><Icon name="scan"/> Bill X-Ray</div><div className="quote-values"><del>₹1,154</del> → <strong>₹804</strong></div><span className="pill green">₹350 potential savings</span></div>
    <div><div className="voice-switch">{Object.keys(voices).map(v=><button type="button" key={v} aria-pressed={v===voice} onClick={()=>setVoice(v)}>{v}</button>)}</div><p aria-live="polite">{voices[voice]}</p></div>
  </div>;
}

function SplitPreview(){
  const [qr,setQr]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function generate(event){
    event.preventDefault();
    const vpa=new FormData(event.currentTarget).get("vpa");
    setBusy(true);setError("");
    try{
      const res=await fetch("/api/split/calculate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amount:"360",names:["You","Friend"],payee:{name:"Split preview",vpa}})});
      if(!res.ok)throw Error("Check the UPI ID and try again.");
      setQr((await res.json()).people[1].upi.qr);
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <form className="product-inset" onSubmit={generate} onChange={()=>setQr("")}><div className="sample-title"><Icon name="split"/> Dinner for two <strong>₹360</strong></div>
    <p>₹180 each. Preview a scannable QR for your UPI ID.</p><label>Payee UPI ID<input name="vpa" placeholder="name@bank" maxLength={100} required disabled={busy}/></label>
    <button disabled={busy}>{busy?"Preparing…":"Preview ₹180 QR"}</button>{qr&&<img src={qr} width="128" height="128" alt="Payment QR for the ₹180 share"/>}{error&&<p role="alert">{error}</p>}</form>;
}

export default function Landing(){
  return <AccessGate>{({start})=><div className="landing">
    <header className="site-nav"><a href="/" className="brand"><span className="brandmark"><i/><i/><i/></span>Bachat<span>Copilot</span></a><nav aria-label="Page sections"><a href="#features">Features</a><a href="#how">How it Works</a><a href="#stack">Sarvam Stack</a></nav><button className="primary" onClick={start}>Get Started</button></header>
    <main className="site-main"><section className="site-hero"><h1>Your money, finally<br/><em>clear in ₹.</em></h1><p>Daily INR budgets, voice and SMS logging, and a second look at bills before you pay.</p>
    <div className="hero-actions"><button className="primary" onClick={start}>Get Started <Icon name="arrow" size={15}/></button><button onClick={()=>enter("demo")}>Try Instant Demo</button></div><Preview/></section>
    <section id="features" className="feature-band"><div><Icon name="wallet"/><h2>Daily spending.<br/>Down to the paisa.</h2><p>Paste a UPI SMS or speak an expense. Follow your category budgets, then split a shared bill into exact rupee shares.</p><div className="mini-rings">{ledger.summary.categories.slice(0,3).map((c,i)=><div key={c.name}><span className="ring" style={{"--tint":colors[i],"--pct":Math.min(100,c.percent)+"%"}}><span><Icon name={categoryIcons[i]} size={16}/></span></span>{c.name}</div>)}</div></div><SplitPreview/></section>
    <section id="how" className="feature-band quote-band"><div className="product-inset receipt"><div className="sample-title"><Icon name="scan"/>Activa estimate</div><img src="/evidence/activa-grip-crop.png" alt="Handwritten grip charge of ₹154"/><dl>{[["Quoted grip","₹154"],["Published MRP","₹54"],["Optional polish","₹250"]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
    <div><Icon name="scan"/><h2>Check the quote.<br/>Then pay.</h2><p>Try a handwritten estimate offline. Compare the cropped charge with the published part price. Python checks the figures in integer paise before your assistant drafts a counter-offer.</p></div></section>
    <section id="stack" className="stack-band"><h2>Six Sarvam products.<br/>Zero bank logins.</h2><p>Choose CFO, Bestie or Roast, and explore explanations in six Indian languages. Your ledger lives in browser storage. Live features send the inputs they need for processing.</p><div className="stack-products">{products.map(([name,detail])=><div key={name}><strong>{name}</strong><p>{detail}</p></div>)}</div></section>
    <section className="site-cta"><h2>Open your INR workspace.</h2><button className="primary" onClick={start}>Get Started</button></section>
    </main><footer>BachatCopilot <a href="#features">Features ↑</a></footer></div>}</AccessGate>;
}
