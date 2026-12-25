"use client";

import { useEffect, useState } from "react";
import { Payment, Comparison } from "./xray-outcome";
import { money } from "./ui";
import preview from "../generated/demos.json";
import ActivaScan from "./activa-scan";
import {TranslateText} from "./translate";

const honda = preview.corpus.find((reference) => reference.id === "honda-grip-type2");

export default function Xray({record, locale, target, t}) {
  const [index, select] = useState(0);
  const [inspect, setInspect] = useState(false);
  const [language, setLanguage] = useState(preview.config.default_script);
  useEffect(() => setLanguage(locale), [locale]);
  const [scanActive, setScanActive] = useState(false);
  const { document: doc, analysis } = preview.demos[index];
  const explanations=analysis.findings
    ?doc.lines.map((row,i)=>row.description+": "+analysis.findings[i].reason)
    :[...analysis.clauses.map(clause=>clause.text),...analysis.legal_context.map(reference=>reference.question+" "+reference.caveat)];

  function openDemo(next) {
    if (next === index) return;
    select(next);
    setInspect(false);
    setScanActive(false);
  }

  return (
    <div className="xray">
      <h1>{t("Bill X-Ray","बिल एक्स-रे")}</h1>
      <nav aria-label="Demo documents">
        {preview.demos.map(({ document }, i) => (
          <div className="tab" key={document.id}>
            <button type="button" aria-pressed={i === index} onClick={() => openDemo(i)}>{document.title}</button>
            {i > 0 && <button type="button" disabled title="Available with the Sarvam pipeline">Run live</button>}
          </div>
        ))}
      </nav>
      <div className="bento-grid xray-grid" data-scan-active={scanActive}>
        {!scanActive && <div className="bento-stack">
          {analysis.findings && <Comparison key={doc.id} analysis={analysis} t={t}/>}
          {analysis.findings ? (
            <section className="panel">
              <h2>{t("Quote breakdown","अनुमान का विवरण")}</h2>
              {doc.lines.map((row, i) => (
                <div key={row.id} className="item">
                  <div><strong>{row.description}</strong><small>{analysis.findings[i].reason}</small></div>
                  {row.id === "grip" ? (
                    <button type="button" className="amount" aria-expanded={inspect} aria-controls="grip-evidence" onClick={() => setInspect(!inspect)}>{money(row.line_paise)}</button>
                  ) : <span>{money(row.line_paise)}</span>}
                  {row.id === "grip" && inspect && (
                    <section id="grip-evidence" className="evidence">
                      <h3>{t("The Tap · price evidence","द टैप · कीमत का प्रमाण")}</h3>
                      <img src="/evidence/activa-grip-crop.png" alt="Highlighted handwritten grip cover row charging ₹154 in the synthetic estimate" />
                      <a href={honda.source} target="_blank" rel="noreferrer"><strong>{money(honda.max_paise)} published MRP</strong> · Honda</a>
                      <small>Part {honda.part_number} · {honda.fitment}</small>
                      {honda.evidence_screenshot.status === "captured" && <img src={honda.evidence_screenshot.path} alt={honda.evidence_screenshot.alt} />}
                    </section>
                  )}
                </div>
              ))}
            </section>
          ) : (
            <section className="panel">
              <h2>{money(analysis.deposit_paise)} refundable deposit</h2>
              {analysis.clauses.map((clause) => <p key={clause.id}>{clause.text}</p>)}
              {analysis.legal_context.map((reference) => (
                <aside key={reference.id} className="question"><strong>Confirm first</strong><p>{reference.question}</p><small>{reference.caveat}</small><a href={reference.source}>Read sections 11(1) and 11(2)</a></aside>
              ))}
            </section>
          )}
        </div>}
        <div className="bento-stack">
          {index === 0 && <ActivaScan honda={honda} onActive={setScanActive} record={record} locale={locale} target={target} t={t} />}
          {!scanActive && <>
            <section className="panel">
              <h2>{t("Counter-offer","काउंटर-ऑफ़र")}</h2>
              <div className="live-controls">{preview.config.languages.map(({ id, label }) => <button className="language" type="button" key={id} aria-pressed={language === id} onClick={() => setLanguage(id)}>{label}</button>)}</div>
              <details><summary>{t("Translate explanations","स्पष्टीकरण का अनुवाद")}</summary><TranslateText key={doc.id} text={explanations.join("\n")} target={target||"en-IN"} t={t} original={false}/></details>
              <TranslateText key={doc.id+language} text={doc.scripts[language]} source={language} target={target||language} t={t}/>
              {language !== preview.config.default_script && <small lang="en-IN">{doc.scripts["en-IN"]}</small>}
            </section>
            {analysis.findings && <Payment key={doc.id} id={doc.id} analysis={analysis} record={record} t={t}/>}
          </>}
        </div>
      </div>
    </div>
  );
}
