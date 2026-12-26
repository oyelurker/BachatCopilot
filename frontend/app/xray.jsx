"use client";

import { useEffect, useState } from "react";
import { Payment, Comparison } from "./xray-outcome";
import { money } from "./ui";
import preview from "../generated/demos.json";
import ActivaScan from "./activa-scan";
import {TranslateText} from "./translate";

const honda = preview.corpus.find((reference) => reference.id === "honda-grip-type2");

export default function BillCheck({record, locale, target, t, initialReplay}) {
  const [index, select] = useState(null);
  const [paid,setPaid]=useState("");
  const [inspect, setInspect] = useState(false);
  const [language, setLanguage] = useState(preview.config.default_script);
  useEffect(() => setLanguage(locale), [locale]);
  const { document: doc, analysis } = preview.demos[index] || {};
  const explanations=!analysis ? [] : analysis.findings
    ?doc.lines.map((row,i)=>row.description+": "+analysis.findings[i].reason)
    :[...analysis.clauses.map(clause=>clause.text),...analysis.legal_context.map(reference=>reference.question+" "+reference.caveat)];

  function openDemo(next) {
    if (next === index) return;
    select(next);
    setPaid("");
    setInspect(false);
  }

  return (
    <div className="xray">
      <ActivaScan initialReplay={initialReplay} honda={honda} onStart={()=>openDemo(null)} showResult={index===null} record={record} locale={locale} target={target} t={t}>
        {preview.demos.map(({ document }, i) => (
          <button key={document.id} type="button" aria-pressed={i === index} onClick={() => openDemo(i)}>{document.title} · {t("sample","नमूना")}</button>
        ))}
      </ActivaScan>
      {analysis&&<div className="bento-grid xray-grid bill-sample-result">
        <div className="bento-stack">
          {analysis.findings ? (
            <section className="panel">
              <h2>{doc.title}</h2>
              {doc.lines.map((row, i) => (
                <div key={row.id} className="item">
                  <div><strong>{row.description}</strong><small>{analysis.findings[i].reason}</small></div>
                  {row.id === "grip" ? (
                    <button type="button" className="amount" aria-expanded={inspect} aria-controls="grip-evidence" onClick={() => setInspect(!inspect)}>{money(row.line_paise)}</button>
                  ) : <span>{money(row.line_paise)}</span>}
                  {row.id === "grip" && inspect && (
                    <section id="grip-evidence" className="evidence">
                      <h3>{t("Price evidence","कीमत का प्रमाण")}</h3>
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
              <h2>{doc.title}</h2><p>{money(analysis.deposit_paise)} {t("refundable deposit","वापसी योग्य जमा")}</p>
              {analysis.clauses.map((clause) => <p key={clause.id}>{clause.text}</p>)}
              {analysis.legal_context.map((reference) => (
                <aside key={reference.id} className="question"><strong>Confirm first</strong><p>{reference.question}</p><small>{reference.caveat}</small><a href={reference.source}>Read sections 11(1) and 11(2)</a></aside>
              ))}
            </section>
          )}
          {analysis.findings && <Comparison key={doc.id} analysis={analysis} t={t} apply={setPaid}/>}
        </div>
        <div className="bento-stack">
            <section className="panel">
              <h2>{t("Counter-offer","काउंटर-ऑफ़र")}</h2>
              <div className="live-controls">{preview.config.languages.map(({ id, label }) => <button className="language" type="button" key={id} aria-pressed={language === id} onClick={() => setLanguage(id)}>{label}</button>)}</div>
              <details><summary>{t("Translate explanations","स्पष्टीकरण का अनुवाद")}</summary><TranslateText key={doc.id} text={explanations.join("\n")} target={target||"en-IN"} t={t} original={false}/></details>
              <p lang={language}>{doc.scripts[language]}</p>
              {language !== preview.config.default_script && <small lang="en-IN">{doc.scripts["en-IN"]}</small>}
            </section>
            {analysis.findings && <Payment key={doc.id} id={doc.id} analysis={analysis} record={record} t={t} paid={paid} setPaid={setPaid}/>}
        </div>
      </div>}
    </div>
  );
}
