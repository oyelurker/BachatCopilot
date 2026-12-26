"use client";

import {useEffect,useRef,useState} from "react";
import {request} from "./session";

export default function ProtectedAudio({src, playerRef, onError, buttonLabel, body, ...props}) {
  const pending=useRef(null);
  const objectUrl=useRef("");
  const [url,setUrl]=useState("");
  const [loading,setLoading]=useState(false);

  useEffect(()=>()=>{
    pending.current?.abort();
    if(objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  },[]);

  async function play(){
    if(pending.current) return;
    const controller=new AbortController();
    pending.current=controller;
    setLoading(true);
    try {
      const options=body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {};
      const response=await request(src,{...options,signal:controller.signal});
      if(!response.ok) throw Error("Audio unavailable");
      const blob=await response.blob();
      if(controller.signal.aborted) return;
      objectUrl.current=URL.createObjectURL(blob);
      setUrl(objectUrl.current);
    } catch {
      if(!controller.signal.aborted) onError?.();
    } finally {
      if(!controller.signal.aborted) setLoading(false);
      pending.current=null;
    }
  }

  return url?<audio {...props} ref={playerRef} src={url} autoPlay onError={onError}/>:
    <button type="button" disabled={loading} onClick={play}>{loading?"Loading audio…":buttonLabel||props["aria-label"]}</button>;
}
