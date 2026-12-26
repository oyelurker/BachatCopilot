"use client";

import {useRef,useState} from "react";
import AccessGate from "./access";
import {access,enter} from "./session";
import {Icon,categoryIcons,money} from "./ui";
import {BalanceTrend} from "../components/ui/budget-overview";
import MoneyRiver from "../components/ui/money-river";
import PhoneScrollHero from "../components/ui/phone-scroll-hero";
import {initialOverview} from "./overview-data";
import ledger from "../generated/ledger.json";
import "./entry.css";
import "./landing.css";

const products = [
  ["Document AI","Reads the estimate."], ["Sarvam 105B","Drafts a counter-offer."],
  ["Prism","Flags optional charges."], ["Saaras","Transcribes voice entries."],
  ["Mayura","Translates explanations."], ["Bulbul","Voices your briefing."]
];

const sections = [
  ["assistant","Voiced Assistant"], ["budget","Budgets"], ["money-flow","Money River"],
  ["quick-log","Quick Log"], ["bill-check","Bill Check"], ["upi","UPI Split"], ["bills","Bills"]
];

const summary = ledger.summary;
const sampleCategories = summary.categories.slice(0,3);
const shades = ["#a9eb46","#769df2","#fb8d5d"];
const lunch = 24000;
const foodLeft = money(sampleCategories[0].remaining_paise - lunch);
const lunchSummary = {
  ...summary,
  left:summary.left-lunch,
  spent:summary.spent+lunch,
  daily:summary.daily.map((amount,index)=>index >= summary.day-1 ? amount+lunch : amount)
};
const sampleDay = summary.month+"-"+String(summary.day).padStart(2,"0");
const overview = initialOverview(true,sampleDay);
const recentSampleExpenses = ledger.state.entries.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,2);
const sampleLunch = {id:"landing-lunch",merchant:"Lunch",category:"Food",amount_paise:lunch};
const voices = {
  CFO: `You have ${foodLeft} left for Food this month.`,
  Bestie: `Lunch is logged. You’ve still got ${foodLeft} left for Food this month.`,
  Roast: `Lunch got its ${money(lunch)}. Your Food budget still has ${foodLeft} to defend.`
};
const demo = () => enter("demo");
function openBillReplay() {
  if (access().mode) location.assign("/app#xray-replay");
  else enter("demo","","xray-replay");
}
const english = value => value;

function Brand() {
  return <a href="/" className="brand"><span className="brandmark" aria-hidden="true"><i/><i/><i/></span>Bachat<span>Copilot</span></a>;
}

function SampleCategories() {
  return <ul className="landing-categories">
    {sampleCategories.map((category,index)=><li key={category.name}>
      <span className="landing-category-icon" style={{"--category-color":shades[index]}}><Icon name={categoryIcons[index]} size={15}/></span>
      <span>{category.name}<small>of {money(category.budget)}</small></span>
      <strong>{money(category.spent)}</strong>
    </li>)}
  </ul>;
}

function LandingHeader() {
  const menu=useRef(null);
  return <header className="landing-nav">
    <Brand/>
    <nav className="landing-desktop-nav" aria-label="Page sections"><a href="#features">Product</a><a href="#access">Access</a></nav>
    <button className="landing-primary" type="button" onClick={demo}>Try demo</button>
    <details className="landing-mobile-menu" ref={menu}>
      <summary aria-label="Page sections"><span aria-hidden="true">☰</span></summary>
      <nav aria-label="Mobile page sections" onClick={()=>{menu.current.open=false;}}><a href="#features">Product</a><a href="#access">Access</a></nav>
    </details>
  </header>;
}

function PhonePreview({saved}) {
  const budget=saved?lunchSummary:summary;
  const recent=saved?[sampleLunch,recentSampleExpenses[0]]:recentSampleExpenses;
  return <div className="landing-phone-content" aria-label="Sample BachatCopilot overview">
    <div className="landing-phone-brand"><span className="brandmark" aria-hidden="true"><i/><i/><i/></span><strong>BachatCopilot</strong><span className="landing-phone-chip"><Icon name="plus" size={13}/> Log expense</span></div>
    <div className="landing-phone-heading"><div><strong>Overview</strong><small>Sample data</small></div><Icon name="spark" size={19}/></div>
    <div className="landing-phone-balance">
      <b>Available to spend</b>
      <strong>{money(budget.left)}</strong>
      <small>{money(budget.spent)} spent of {money(budget.budget)} budgeted</small>
      <div className="landing-phone-chart"><small>Budget remaining this month</small><BalanceTrend summary={budget} hasBudget t={english}/></div>
    </div>
    <div className="landing-phone-recent">
      <b>Recent transactions</b>
      <ul>{recent.map(expense=><li key={expense.id}>
        <span><strong>{expense.merchant}</strong><small>{expense.category}</small></span>
        <strong>{money(expense.amount_paise)}</strong>
      </li>)}</ul>
    </div>
    <div className="landing-phone-nav" aria-hidden="true">
      {[["home","Overview"],["adjust","Transactions"],["wallet","Budgets"],["dashboard","Tools"]].map(([icon,label])=>
        <span key={label}><Icon name={icon} size={15}/>{label}</span>)}
    </div>
  </div>;
}

function PhoneCallouts({saved}) {
  return <>
    <div className="landing-callout landing-callout-voice">
      <span className="landing-callout-icon"><Icon name="mic" size={19}/></span>
      <div><strong>Paid {money(lunch)} for lunch</strong><span className="landing-waveform" aria-hidden="true"/></div>
    </div>
    <div className="landing-callout landing-callout-saved" data-saved={saved} aria-hidden={!saved}>
      <Icon name="check" size={19}/><strong>Saved to Food</strong>
    </div>
  </>;
}

function SplitPreview() {
  const [qr,setQr]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function generate(event) {
    event.preventDefault();
    const vpa=new FormData(event.currentTarget).get("vpa");
    setBusy(true);
    setError("");
    try {
      const res=await fetch("/api/split/calculate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amount:"360",names:["You","Friend"],payee:{name:"Split preview",vpa}})});
      if (!res.ok) throw Error("Check the UPI ID and try again.");
      setQr((await res.json()).people[1].upi.qr);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="landing-demo-card landing-split" onSubmit={generate} onChange={()=>{setQr("");setError("");}}>
    <div className="landing-demo-heading"><Icon name="split"/> Dinner for two <strong>₹360</strong></div>
    <p>₹180 each. Preview a scannable QR for your UPI ID.</p>
    <label>Payee UPI ID<input name="vpa" placeholder="name@bank" maxLength={100} required disabled={busy}/></label>
    <button disabled={busy}>{busy?"Preparing…":"Preview ₹180 QR"}</button>
    {qr&&<img src={qr} width="128" height="128" alt="Payment QR for the ₹180 share"/>}
    {error&&<p role="alert">{error}</p>}
  </form>;
}

function VoicePreview() {
  const [voice,setVoice]=useState("CFO");
  return <div className="landing-voice">
    <div className="landing-voice-context"><strong>Lunch</strong><small>Food</small><b>{money(lunch)}</b></div>
    <div className="landing-conversation">
      <p className="landing-question">How does this fit my budget?</p>
      <p className="landing-answer" aria-live="polite">{voices[voice]}</p>
      <div className="landing-voice-actions">
        <button type="button" onClick={()=>enter("demo","","briefing")}><Icon name="play" size={15}/>Play briefing</button>
        <div className="landing-voices" role="group" aria-label="Assistant personalities">
          {Object.keys(voices).map(option=><button key={option} type="button" aria-pressed={option===voice} onClick={()=>setVoice(option)}>{option}</button>)}
        </div>
      </div>
    </div>
  </div>;
}

const logExamples = {
  Voice: ["mic","“Paid ₹240 for lunch today.”"],
  "Bank SMS": ["chat","₹240 debited via UPI at a café."],
  Manual: ["plus","Lunch · Food · ₹240"]
};

function LogPreview() {
  const [method,setMethod]=useState("Voice");
  return <div className="landing-demo-card landing-log-preview">
    <div className="landing-demo-heading"><Icon name="plus"/>Log expense<small>Example</small></div>
    <div className="landing-voices" role="group" aria-label="Expense logging methods">
      {Object.entries(logExamples).map(([label,[icon]])=><button key={label} type="button" aria-pressed={label===method} onClick={()=>setMethod(label)}><Icon name={icon} size={15}/>{label}</button>)}
    </div>
    <blockquote aria-live="polite">{logExamples[method][1]}</blockquote>
    <div className="landing-log-detail"><span><Icon name="food"/>Food</span><strong>₹240</strong></div>
  </div>;
}

export default function Landing() {
  const [saved,setSaved]=useState(false);
  return <AccessGate>{({start})=><div className="landing" id="top">
    <LandingHeader/>
    <main className="landing-main">
      <PhoneScrollHero callouts={<PhoneCallouts saved={saved}/>} onSaveReveal={setSaved} title={<>
        <h1 id="landing-title">Know what you can spend.</h1>
        <p className="landing-intro">Log an expense in seconds. See what it does to your budget.</p>
        <div className="landing-actions">
          <button className="landing-primary" type="button" onClick={demo}>Try instant demo</button>
          <button type="button" onClick={openBillReplay}>Bill Check <Icon name="arrow" size={16}/></button>
        </div>
      </>}><PhonePreview saved={saved}/></PhoneScrollHero>

      <div id="features">
      <p className="landing-input-strip" aria-label="Expense logging options">Voice <span aria-hidden="true">·</span> Bank SMS <span aria-hidden="true">·</span> Manual entry</p>
      <section className="landing-assistant" id="assistant">
        <div className="landing-copy">
          <h2>Ask about your money.</h2>
          <p>Start with a transaction, get an answer in context.</p>
        </div>
        <VoicePreview/>
      </section>
      </div>

      <section className="landing-section landing-budget" id="budget">
        <div className="landing-copy"><p className="landing-kicker">Budgets &amp; Money River</p>
          <h2>Know what you have left.</h2>
          <p>Set monthly limits by category, see where you’re spending, and use Money River to see how your logged income flows into expenses.</p>
        </div>
        <div className="landing-demo-card landing-budget-preview">
          <div className="landing-demo-heading"><Icon name="wallet"/>Monthly budget<small>Sample data</small></div>
          <div className="landing-budget-total"><strong>{money(summary.spent)}</strong><small>of {money(summary.budget)} spent</small></div>
          <div className="landing-budget-meter" aria-hidden="true"><span style={{width:(summary.spent / summary.budget)*100+"%"}}/></div>
          <SampleCategories/>
        </div>
      </section>

      <section className="landing-flow" id="money-flow">
        <div className="landing-copy"><h2>See where your money went.</h2><p>Follow sample income into spending categories and compare a month, quarter, or year.</p></div>
        <MoneyRiver entries={ledger.state.entries} income={overview.income} history={overview.history} today={sampleDay} locale="en-IN" t={english}/>
      </section>

      <section className="landing-section landing-capture" id="quick-log">
        <div className="landing-copy"><p className="landing-kicker">Voice, SMS &amp; manual entry</p>
          <h2>Log it while it’s fresh.</h2>
          <p>Record what you spent, paste a bank SMS, or enter it manually. Review the amount and category before saving to your ledger.</p>
        </div>
        <LogPreview/>
      </section>

      <section className="landing-bill-section" aria-labelledby="landing-bills-title">
        <div className="landing-copy"><h2 id="landing-bills-title">Before and after you pay.</h2>
          <p>Review a quote before paying, then work out what everyone owes on a shared bill.</p>
        </div>
        <div className="landing-bill-grid">
          <article className="landing-tool-card" id="bill-check">
            <h3><Icon name="scan"/>Bill Check</h3>
            <p>Spot optional charges and compare prices. Explore the Activa sample estimate in the demo.</p>
            <div className="landing-demo-card landing-quote">
              <div className="landing-demo-heading">Activa estimate<small>Sample quote</small></div>
              <img src="/evidence/activa-grip-crop.png" alt="Handwritten grip charge of ₹154" loading="lazy"/>
              <div><del>₹1,154 quoted</del><strong>₹804 proposed</strong></div>
              <p>₹350 potential savings</p>
              <button type="button" onClick={()=>enter("demo","","xray")}>Explore Bill Check <Icon name="arrow" size={15}/></button>
            </div>
          </article>
          <article className="landing-tool-card" id="upi">
            <h3><Icon name="split"/>UPI Split</h3>
            <p>Split a bill evenly or set custom shares. Generate a UPI QR for each person’s share.</p>
            <SplitPreview/>
          </article>
        </div>
        <article className="landing-bills" id="bills">
          <div className="landing-demo-heading"><Icon name="calendar"/>Upcoming bills</div>
          <p>Log due dates and mark bills paid from your calendar.</p>
          <ul>{overview.bills.map(bill=><li key={bill.id}><span>{bill.name}</span><strong>{money(bill.amount_paise)}</strong></li>)}</ul>
          <button type="button" onClick={()=>enter("demo","","bills")}>Open sample bill calendar <Icon name="arrow" size={15}/></button>
        </article>
      </section>

      <section className="landing-privacy" id="privacy">
        <div className="landing-copy"><h2>Your ledger lives in this browser.</h2><p>Instant Demo opens with sample data. When you use a live Sarvam feature, the inputs it needs, such as a recording or a quote, are sent for processing.</p></div>
        <details className="landing-integrations" id="stack">
          <summary>Explore the six Sarvam integrations</summary>
          <dl>{products.map(([name,detail])=><div key={name}><dt>{name}</dt><dd>{detail}</dd></div>)}</dl>
        </details>
      </section>
      <section className="landing-access" id="access">
        <div className="landing-copy">
          <h2>Choose how to get started.</h2>
        </div>
        <dl className="landing-access-options">
          <div><dt>Instant Demo</dt><dd>Explore with sample data.</dd></div>
          <div><dt>Access Code</dt><dd>Use an invitation for live Sarvam features.</dd></div>
          <div><dt>Bring Your Own Key</dt><dd>Use your Sarvam credits for this browser session.</dd></div>
        </dl>
        <div className="landing-actions"><button className="landing-primary" type="button" onClick={start}>Get started <Icon name="arrow" size={17}/></button><button type="button" onClick={demo}>Try instant demo</button></div>
      </section>
    </main>
    <footer className="landing-footer"><Brand/><nav aria-label="Footer navigation">{[...sections,["privacy","Privacy"],["access","Access"]].map(([id,label])=><a key={id} href={"#"+id}>{label}</a>)}</nav><a href="#top">Back to top ↑</a></footer>
  </div>}</AccessGate>;
}
