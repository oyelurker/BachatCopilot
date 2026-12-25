"use client";

import {useEffect,useRef} from "react";
import {Icon} from "./ui";

export default function WorkspacePanel({title,view,close,t,children}) {
  const dialog=useRef(null);
  const heading=useRef(null);
  useEffect(()=>{
    const element=dialog.current;
    const opener=document.activeElement;
    element.showModal();
    return ()=>{
      element.close();
      queueMicrotask(()=>{
        if(opener instanceof HTMLElement && opener.isConnected && !document.querySelector("dialog[open]")) {
          opener.focus({preventScroll:true});
        }
      });
    };
  },[]);
  useEffect(()=>{
    dialog.current.scrollTop=0;
    heading.current.focus({preventScroll:true});
  },[view]);
  return <dialog className="workspace-panel" data-view={view} ref={dialog} aria-labelledby="workspace-panel-title" onCancel={event=>{event.preventDefault();close();}}>
    <header className="section-title workspace-panel-header">
      <h2 id="workspace-panel-title" ref={heading} tabIndex={-1}>{title}</h2>
      <button type="button" className="square" onClick={close} aria-label={t("Close panel","पैनल बंद करें")}><Icon name="close"/></button>
    </header>
    {children}
  </dialog>;
}
