"use client";

import { useState } from "react";
import preview from "../generated/demos.json";
import ActivaScan from "./activa-scan";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 });
const money = (paise) => rupees.format(paise / 100);
const honda = preview.corpus.find((reference) => reference.id === "honda-grip-type2");

export default function Home() {
  const [index, select] = useState(0);
  const [inspect, setInspect] = useState(false);
  const [language, setLanguage] = useState(preview.config.default_script);
  const [paid, setPaid] = useState("");
  const [savedPayment, setSavedPayment] = useState(null);
  const [scanActive, setScanActive] = useState(false);
  const { document: doc, analysis } = preview.demos[index];

  function openDemo(next) {
    if (next === index) return;
    select(next);
    setInspect(false);
    setPaid("");
    setSavedPayment(null);
    setScanActive(false);
  }

  return (
    <main>
      <header><strong>BachatCopilot</strong><span>Offline demo</span></header>
      <h1>Check the quote<br />before you say yes.</h1>
      <nav aria-label="Demo documents">
        {preview.demos.map(({ document }, i) => (
          <div className="tab" key={document.id}>
            <button type="button" aria-pressed={i === index} onClick={() => openDemo(i)}>{document.title}</button>
            {i > 0 && <button type="button" disabled title="Available with the Sarvam pipeline">Run live</button>}
          </div>
        ))}
      </nav>
      {index === 0 && <ActivaScan honda={honda} onActive={setScanActive} />}
      {!scanActive && (analysis.findings ? (
        <>
          <section className="hero" aria-label="Estimate comparison">
            {analysis.estimate_reduction_percent > 0 && <h2>{analysis.estimate_reduction_percent}% off estimate</h2>}
            <p>{money(analysis.original_paise)}{analysis.original_paise !== analysis.proposed_paise && <> → {money(analysis.proposed_paise)}</>}</p>
          </section>
          <section className="panel">
            {doc.lines.map((row, i) => (
              <div key={row.id} className="item">
                <div><strong>{row.description}</strong><small>{analysis.findings[i].reason}</small></div>
                {row.id === "grip" ? (
                  <button type="button" className="amount" aria-expanded={inspect} aria-controls="grip-evidence" onClick={() => setInspect(!inspect)}>{money(row.line_paise)}</button>
                ) : <span>{money(row.line_paise)}</span>}
                {row.id === "grip" && inspect && (
                  <section id="grip-evidence" className="evidence">
                    <img src="/evidence/activa-grip-crop.png" alt="Highlighted handwritten grip cover row charging ₹154 in the synthetic estimate" />
                    <a href={honda.source} target="_blank" rel="noreferrer"><strong>{money(honda.max_paise)} published MRP</strong> · Honda</a>
                    <small>Part {honda.part_number} · {honda.fitment}</small>
                    {honda.evidence_screenshot.status === "captured" && <img src={honda.evidence_screenshot.path} alt={honda.evidence_screenshot.alt} />}
                  </section>
                )}
              </div>
            ))}
          </section>
        </>
      ) : (
        <section className="panel">
          <h2>{money(analysis.deposit_paise)} refundable deposit</h2>
          {analysis.clauses.map((clause) => <p key={clause.id}>{clause.text}</p>)}
          {analysis.legal_context.map((reference) => (
            <aside key={reference.id} className="question"><strong>Confirm first</strong><p>{reference.question}</p><small>{reference.caveat}</small><a href={reference.source}>Read sections 11(1) and 11(2)</a></aside>
          ))}
        </section>
      ))}
      {!scanActive && (
      <section className="panel">
        <h2>Counter-offer</h2>
        {preview.config.languages.map(({ id, label }) => <button className="language" type="button" key={id} aria-pressed={language === id} onClick={() => setLanguage(id)}>{label}</button>)}
        <p lang={language}>{doc.scripts[language]}</p>
        {language !== preview.config.default_script && <small lang="en-IN">{doc.scripts["en-IN"]}</small>}
      </section>
      )}
      {analysis.findings && (
        <form className="panel" onSubmit={(event) => { event.preventDefault(); setSavedPayment(paid); }}>
          <label htmlFor="payment"><strong>What did you pay?</strong></label>
          <div className="payment"><input id="payment" type="number" min="0" step="0.01" required value={paid} onChange={(event) => setPaid(event.target.value)} /><button>Save</button></div>
          {savedPayment !== null && <p role="status">Recorded for this session: ₹{savedPayment}</p>}
        </form>
      )}
    </main>
  );
}
