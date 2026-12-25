"use client";
import {useEffect,useRef,useState} from "react";
import {request} from "./session";

export default function ProtectedAudio({src, autoplay=false, playerRef, onError, ...props}) {
  const [started,setStarted]=useState(autoplay);
  const [url,setUrl]=useState("");
  const errorRef=useRef(onError);
  errorRef.current=onError;
  useEffect(()=>{
    if(!started) return;
    const controller=new AbortController();
    let objectUrl;
    request(src,{signal:controller.signal}).then(async response=>{
      if(!response.ok) throw Error("Audio unavailable");
      const blob=await response.blob();
      if(controller.signal.aborted) return;
      objectUrl=URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(()=>{if(!controller.signal.aborted){setStarted(false);errorRef.current?.();}});
    return ()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[src,started]);
  return url?<audio {...props} ref={playerRef} src={url} autoPlay onError={onError}/>:
    <button type="button" disabled={started} onClick={()=>setStarted(true)}>{started?"Loading audio…":props["aria-label"]}</button>;
}
