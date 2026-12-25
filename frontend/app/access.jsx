"use client";
import {useEffect, useRef, useState} from "react";
import {access, enter} from "./session";

async function verify(code) {
  const response = await fetch("/api/access/verify", {
    method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({code})
  });
  if (!response.ok) throw Error(response.status === 403 ? "That access code wasn’t recognized." : "Couldn’t verify the code. Try again.");
  enter("live", code);
}

export default function AccessGate({app = false, children}) {
  const [mode,setMode] = useState(null);
  const [open,setOpen] = useState(false);
  const [choice,setChoice] = useState("demo");
  const [secret,setSecret] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const dialog = useRef(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const current = access().mode;
    const url = new URL(location.href);
    const code = url.searchParams.get("code");
    if (url.searchParams.has("code")) {
      url.searchParams.delete("code");
      history.replaceState(null,"",url.pathname + url.search + url.hash);
      setOpen(true); setChoice("live"); setBusy(true);
      verify(code).catch(e=>setError(e.message)).finally(()=>setBusy(false));
    } else if (app && !current) setOpen(true);
    setMode(current || "");
  }, [app]);

  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  function close() {
    if (busy) return;
    if (app && !mode) { location.assign("/"); return; }
    setOpen(false); setError(""); setSecret("");
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      if (choice === "live") await verify(secret.trim());
      else enter(choice, choice === "byok" ? secret.trim() : "");
    } catch (e) { setError(e.message); setBusy(false); }
  }
  return <>{(!app || mode) && children({mode, start:()=>{setChoice(mode || "demo");setOpen(true);}})}
    {open && <dialog className="access-modal" ref={dialog} aria-labelledby="access-title" onCancel={e=>{e.preventDefault();close();}}>
      <div className="section-title"><h2 id="access-title">Get started</h2><button type="button" aria-label="Close" disabled={busy} onClick={close}>×</button></div>
      <form onSubmit={submit}><fieldset disabled={busy}>
        {[
          ["demo","Instant demo","Free · Explore the sample ledger and bill replay."],
          ["live","Access code","Use an invitation to unlock live Sarvam features."],
          ["byok","Bring your own key","Use your Sarvam credits for this browser session."]
        ].map(([id,title,detail])=><label className="access-option" key={id}><input type="radio" name="access" checked={choice===id} onChange={()=>{setChoice(id);setSecret("");setError("");}}/><span><strong>{title}</strong><small>{detail}</small></span></label>)}
        {choice!=="demo" && <label>{choice==="live"?"Access code":"Sarvam API key"}<input key={choice} type="password" autoComplete="off" required pattern="[!-~]+" value={secret} onChange={e=>setSecret(e.target.value)}/></label>}
        {error&&<p role="alert">{error}</p>}
        <button className="primary" type="submit">{busy?"Opening…":choice==="demo"?"Open instant demo":choice==="live"?"Verify & open app":"Open with my key"}</button>
      </fieldset></form>
    </dialog>}
  </>;
}
