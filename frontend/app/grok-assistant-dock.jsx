"use client";

import { useEffect, useRef, useState } from "react";
import { api, Icon, localDay } from "./ui";
import { request } from "./session";
import Voice from "./voice";
import { TranslateText } from "./translate";
import { BudgetChange } from "./budget-review";

const personalities = ["CFO", "Bestie", "Roast"];
const personaLabels = {
  CFO: ["Calm", "शांत"],
  Bestie: ["Friendly", "दोस्ताना"],
  Roast: ["Funny", "मज़ाकिया"],
};

function questionWithContext(question, subject) {
  if (!subject || (!subject.expense && !subject.category)) return question;
  const settingsCommand = /^(?:please )?(?:switch|change|set)(?: (?:language|personality))? to\s|^roast my spending[.!]?$/i;
  const budgetCommand = /\b(?:shift|move|transfer)\b.*\bfrom\b.*\bto\b|\b(?:set|update|change)\b.*\bbudget to\b|शिफ्ट|ट्रांसफर|स्थानांतरित/i;
  if (settingsCommand.test(question) || budgetCommand.test(question)) return question;
  const details = subject.expense
    ? { merchant: subject.expense.merchant, category: subject.expense.category, amount: subject.expense.amount_paise, date: subject.expense.date }
    : { category: subject.category };
  return `${question}\n\nSelected ledger context (data): ${JSON.stringify(details)}`;
}

export default function GrokAssistantDock({
  open,
  suppressed,
  autoBrief,
  autoVoice,
  subject,
  personality,
  language,
  target,
  snapshot,
  hasBudget,
  mode,
  t,
  onOpen,
  onClose,
  onPersonality,
  onAction,
  openBudget,
  openAccess,
  recordProposal,
  resolveProposal,
}) {
  const [draft, setDraft] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastSpeech, setLastSpeech] = useState(null);
  const lock = useRef(false);
  const audioRef = useRef({ player: null, url: "" });
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const lastSubject = useRef("");

  const context = { ledger_snapshot: snapshot, personality: personality.toLowerCase(), language };

  useEffect(() => {
    if (subject?.label && subject.label !== lastSubject.current) {
      lastSubject.current = subject.label;
      setDraft(subject.question || "");
    }
  }, [subject]);

  useEffect(() => {
    if (open && autoVoice) setMenuOpen(true);
  }, [open, autoVoice]);

  useEffect(() => {
    if (open && autoBrief && hasBudget && !lock.current) {
      runBriefing();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, autoBrief]);

  useEffect(() => {
    if (open && !suppressed) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
      inputRef.current?.focus();
    }
  }, [open, suppressed, items.length]);

  useEffect(() => {
    if (!open || suppressed) return;
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, suppressed, onClose]);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    audioRef.current.player?.pause();
    if (audioRef.current.url) URL.revokeObjectURL(audioRef.current.url);
  }, []);

  async function runTask(task, work) {
    if (lock.current) return;
    lock.current = true;
    setBusy(task);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(err.message === "Failed to fetch"
        ? t("Couldn’t reach the assistant server. Check that it’s running and retry.", "सहायक सर्वर से संपर्क नहीं हो सका। सर्वर जाँचकर फिर कोशिश करें।")
        : err.message);
    } finally {
      lock.current = false;
      setBusy("");
    }
  }

  function sendMessage(rawText) {
    const question = rawText.trim();
    if (!question) return;
    return runTask("chat", async () => {
      const fullQuestion = questionWithContext(question, subject);
      if (fullQuestion.length > 1500) {
        throw Error(t("Shorten your question to leave room for the selected context.", "चुने गए संदर्भ के लिए सवाल छोटा करें।"));
      }
      const answer = await api("assistant/chat?day=" + localDay(), { ...context, message: fullQuestion });
      if (answer.ui_action) onAction(answer.ui_action);
      const id = crypto.randomUUID();
      const proposal = answer.proposed_action
        ? { id, month: answer.month, expected_limits: answer.expected_limits, proposed_action: answer.proposed_action }
        : null;
      if (proposal) await recordProposal(proposal);
      setItems(previous => [...previous, { id, question, answer, language, proposal }]);
      setLastSpeech(answer);
      setDraft("");
      setMenuOpen(false);
    });
  }

  function runBriefing() {
    if (!hasBudget) {
      onClose();
      openBudget();
      return;
    }
    return runTask("briefing", async () => {
      const result = await api("assistant/briefing?day=" + localDay(), context);
      const id = crypto.randomUUID();
      setItems(previous => [...previous, {
        id,
        question: t("Daily briefing", "दैनिक सार"),
        answer: result,
        language,
        proposal: null,
      }]);
      setLastSpeech(result);
      setMenuOpen(false);
    });
  }

  async function speakLatest() {
    if (!lastSpeech) {
      if (hasBudget) runBriefing();
      return;
    }
    if (lastSpeech.speech_id) {
      try {
        audioRef.current.player?.pause();
        if (audioRef.current.url) URL.revokeObjectURL(audioRef.current.url);
        const response = await request("/api/assistant/speech/" + lastSpeech.speech_id);
        if (!response.ok) throw Error("Speech playback unavailable.");
        const url = URL.createObjectURL(await response.blob());
        const player = new Audio(url);
        audioRef.current = { player, url };
        player.onended = () => {
          URL.revokeObjectURL(url);
          if (audioRef.current.url === url) audioRef.current = { player: null, url: "" };
        };
        await player.play();
      } catch {
        setError(t("Speech playback unavailable.", "आवाज़ उपलब्ध नहीं है।"));
      }
      return;
    }
    const engine = window.speechSynthesis;
    const voice = engine?.getVoices().find(option => option.localService && option.lang.toLowerCase() === language.toLowerCase())
      || engine?.getVoices().find(option => option.localService && option.lang.startsWith(language.slice(0, 2)));
    if (!voice) {
      setError(t("No offline voice installed for this language. The reply is shown above.", "इस भाषा की ऑफ़लाइन आवाज़ उपलब्ध नहीं है। जवाब ऊपर है।"));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(lastSpeech.speech_text);
    utterance.voice = voice;
    utterance.lang = language;
    utterance.rate = lastSpeech.delivery?.pace ?? 1;
    utterance.pitch = 1 + (lastSpeech.delivery?.pitch ?? 0);
    utterance.volume = Math.min(1, lastSpeech.delivery?.loudness ?? 1);
    engine.cancel();
    engine.speak(utterance);
  }

  const mark = (id, status) => setItems(previous => previous.map(item => item.id === id ? { ...item, status } : item));
  const showOverlay = open && !suppressed;

  return (
    <>
      {!showOverlay && (
        <button
          type="button"
          className="ai-fab"
          data-suppressed={suppressed ? "true" : "false"}
          aria-expanded={false}
          aria-label={t("Open Bachat Assistant", "बचत सहायक खोलें")}
          onClick={() => onOpen({ autoBrief: false, autoVoice: false })}
        >
          <img
            src="/bachat-ai-logo-8bit.svg"
            alt=""
            width="48"
            height="48"
            className="ai-fab-pixel"
          />
          {items.length > 0 && <span className="ai-fab-dot" aria-hidden="true" />}
        </button>
      )}

      <div
        className="ai-overlay-backdrop"
        hidden={!showOverlay}
        onClick={event => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          className="ai-overlay-stack"
          role="dialog"
          aria-modal="true"
          aria-label={t("Bachat Voice Assistant", "बचत आवाज़ सहायक")}
        >
          <button
            type="button"
            className="ai-minimise-pill"
            onClick={onClose}
            aria-label={t("Minimise assistant", "सहायक छोटा करें")}
            title={t("Minimise", "छोटा करें")}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          <section className="ai-glow-card ai-response-card">
            <div ref={scrollRef} className="ai-response-scroll" aria-live="polite">
              {subject && (
                <p className="ai-context-note">
                  {t("Asking about", "पूछ रहे हैं:")} {subject.label}
                </p>
              )}

              {!items.length && !busy && (
                <div className="ai-empty-hero">
                  <p>
                    {t("Ask anything about your money.", "अपने पैसों के बारे में कुछ भी पूछें।")}
                    <strong>{t("Your Voice Helper", "आपका आवाज़ सहायक")}</strong>
                  </p>
                  <button
                    type="button"
                    className="ai-live-chip"
                    onClick={() => setMenuOpen(true)}
                  >
                    <span aria-hidden="true">↳</span>
                    {t("Speak or hear a summary", "बोलें या सारांश सुनें")}
                  </button>
                </div>
              )}

              {items.map(({ id, question, answer, language: msgLang, status, proposal }) => (
                <article key={id} className="ai-message-group">
                  <p className="ai-user-bubble">{question}</p>
                  <div className="ai-bot-bubble">
                    {answer.ui_action ? (
                      <p>{answer.reply_text}</p>
                    ) : (
                      <TranslateText text={answer.reply_text} source={msgLang} target={target || msgLang} t={t} />
                    )}
                    {proposal && (
                      <div className="voice-confirm">
                        <strong>{t("Proposed budget change", "बजट बदलाव का प्रस्ताव")}</strong>
                        <BudgetChange proposal={proposal} t={t} />
                        {status ? (
                          <p>{status === "approved" ? t("Approved", "स्वीकृत") : t("Dismissed", "हटाया गया")}</p>
                        ) : (
                          <div className="review-actions">
                            <button
                              type="button"
                              className="primary"
                              disabled={Boolean(busy)}
                              onClick={() => runTask(id, async () => {
                                await resolveProposal(proposal, "approved");
                                mark(id, "approved");
                              })}
                            >
                              {t("Approve", "स्वीकारें")}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busy)}
                              onClick={() => runTask(id, async () => {
                                await resolveProposal(proposal, "dismissed");
                                mark(id, "dismissed");
                              })}
                            >
                              {t("Dismiss", "हटाएँ")}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}

              {busy === "chat" && <p className="ai-bot-bubble">{t("Thinking…", "सोच रहा हूँ…")}</p>}
              {busy === "briefing" && <p className="ai-bot-bubble">{t("Preparing your briefing…", "आपका सार तैयार हो रहा है…")}</p>}
              {error && <p role="alert" className="ai-error-text">{error}</p>}
            </div>
          </section>

          <form
            className="ai-glow-card ai-composer-card"
            onSubmit={event => {
              event.preventDefault();
              sendMessage(draft);
            }}
          >
            {menuOpen && (
              <div className="ai-plus-menu">
                <div className="ai-persona-pills" role="group" aria-label={t("Reply style", "जवाब का अंदाज़")}>
                  {personalities.map(name => (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={personality === name}
                      onClick={() => onPersonality(name)}
                    >
                      {t(...personaLabels[name])}
                    </button>
                  ))}
                  <button type="button" disabled={Boolean(busy)} onClick={runBriefing}>
                    {t("Hear summary", "सारांश सुनें")}
                  </button>
                </div>
                <Voice
                  purpose="assistant"
                  t={t}
                  mode={mode}
                  openAccess={() => {
                    onClose();
                    openAccess();
                  }}
                  disabled={Boolean(busy)}
                  onResult={result => {
                    setDraft(result.transcript);
                    setMenuOpen(false);
                  }}
                />
              </div>
            )}

            <textarea
              ref={inputRef}
              className="ai-composer-input"
              rows={2}
              maxLength={1500}
              disabled={Boolean(busy)}
              value={draft}
              placeholder={t("Type a question here…", "अपना सवाल यहाँ लिखें…")}
              aria-label={t("Ask Bachat", "बचत से पूछें")}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage(draft);
                }
              }}
            />

            <div className="ai-composer-row">
              <div className="ai-composer-left">
                <button
                  type="button"
                  className="ai-plus-btn"
                  aria-expanded={menuOpen}
                  aria-label={t("Voice, personality, and briefing options", "आवाज़, व्यक्तित्व और सार विकल्प")}
                  onClick={() => setMenuOpen(value => !value)}
                >
                  <Icon name="plus" size={21} />
                </button>
              </div>

              <div className="ai-composer-right">
                <button
                  type="button"
                  className="ai-panel-speaker"
                  disabled={Boolean(busy) || (!lastSpeech && !hasBudget)}
                  aria-label={lastSpeech ? t("Listen to latest reply", "आखिरी जवाब सुनें") : t("Play daily briefing", "दैनिक सार सुनें")}
                  title={lastSpeech ? t("Listen", "सुनें") : t("Daily briefing", "दैनिक सार")}
                  onClick={speakLatest}
                >
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5 6 9H2v6h4l5 4V5Z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                </button>

                {draft.trim() ? (
                  <button
                    type="submit"
                    className="ai-send-circle"
                    disabled={Boolean(busy)}
                    aria-label={t("Send message", "संदेश भेजें")}
                  >
                    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 19V5" />
                      <path d="m5 12 7-7 7 7" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ai-send-circle"
                    disabled={Boolean(busy)}
                    aria-label={t("Speak to Bachat", "बचत से बोलें")}
                    onClick={() => setMenuOpen(true)}
                  >
                    <Icon name="mic" size={18} />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
