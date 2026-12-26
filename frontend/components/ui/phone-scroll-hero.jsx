"use client";

import {useEffect, useRef} from "react";

export default function PhoneScrollHero({title, children, callouts, onSaveReveal}) {
  const stageRef = useRef(null);

  useEffect(() => {
    const stage = stageRef.current;
    const win = stage.ownerDocument.defaultView;
    const reducedMotion = win.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    function update() {
      frame = 0;
      const start = win.innerHeight * .56;
      const progress = Math.max(0, Math.min(1, (start - stage.getBoundingClientRect().top) / (win.innerHeight * .43)));
      stage.style.setProperty("--phone-progress", progress);
      onSaveReveal(progress >= .68);
    }
    function queueUpdate() {
      if (!frame) frame = win.requestAnimationFrame(update);
    }
    function stop() {
      win.removeEventListener("scroll", queueUpdate);
      win.removeEventListener("resize", queueUpdate);
      if (frame) win.cancelAnimationFrame(frame);
      frame = 0;
    }
    function configure() {
      stop();
      if (reducedMotion.matches) {
        onSaveReveal(true);
        return;
      }
      update();
      win.addEventListener("scroll", queueUpdate, {passive: true});
      win.addEventListener("resize", queueUpdate);
    }

    configure();
    reducedMotion.addEventListener("change", configure);
    return () => {
      stop();
      reducedMotion.removeEventListener("change", configure);
    };
  }, [onSaveReveal]);

  return <section className="landing-hero" aria-labelledby="landing-title">
    <div className="landing-hero-copy">{title}</div>
    <div className="landing-hero-stage" ref={stageRef}>
      <div className="landing-hero-scene">
        <div className="landing-phone">
          <div className="landing-phone-screen">
            <span className="landing-phone-camera" aria-hidden="true"/>
            {children}
          </div>
        </div>
        <div className="landing-phone-callouts">{callouts}</div>
      </div>
    </div>
  </section>;
}
