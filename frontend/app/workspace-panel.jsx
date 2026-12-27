"use client";

import {useEffect,useRef} from "react";
import {Icon} from "./ui";

export default function WorkspacePanel({title,description,view,close,openTools,t,children}) {
  const dialog=useRef(null);
  const heading=useRef(null);
  useEffect(()=>{
    const element=dialog.current;
    const opener=document.activeElement;
    element.showModal();
    return ()=>{
      element.close();
      queueMicrotask(()=>{
        if (document.querySelector("dialog[open]")) return;
        const target = opener instanceof HTMLElement && opener !== document.body && opener.isConnected
          ? opener : document.querySelector('.workspace-nav a[aria-current="page"]');
        target?.focus({preventScroll:true});
      });
    };
  },[]);
  useEffect(()=>{
    dialog.current.scrollTop=0;
    heading.current.focus({preventScroll:true});
  },[view]);
  function onBackdropClick(event) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) close();
  }
  return <dialog className="workspace-panel" data-view={view} ref={dialog} aria-labelledby="workspace-panel-title" onClick={onBackdropClick} onCancel={event=>{event.preventDefault();close();}}>
    <header className="section-title workspace-panel-header">
      <div className="workspace-panel-title">
        <h2 id="workspace-panel-title" ref={heading} tabIndex={-1}>{title}</h2>
        {description && <p>{t(...description)}</p>}
      </div>
      <div className="workspace-panel-nav">
        {openTools && <button type="button" onClick={openTools}>
          <Icon name="dashboard" size={16}/>{t("All tools","सभी टूल्स")}
        </button>}
        <button type="button" className="square" onClick={close} aria-label={t("Close panel","पैनल बंद करें")}><Icon name="close"/></button>
      </div>
    </header>
    <div className="workspace-panel-body">{children}</div>
  </dialog>;
}
