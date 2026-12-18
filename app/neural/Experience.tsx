"use client";

import dynamic from "next/dynamic";
import { eyeSpan, passageSpan } from "./scrollSpan";
import { Component, useEffect, useState, type ReactNode } from "react";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

class Guard extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p>WebGL 2 is required to view this eye.</p> : this.props.children;
  }
}

export default function Experience() {
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(preference.matches);
      if (preference.matches) setFinished(true);
    };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (finished) return;
    function skip(event: KeyboardEvent) {
      if (event.key === "Escape") setFinished(true);
    }
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [finished]);

  return (
    <main style={{ height: `${100 * (1 + eyeSpan + passageSpan)}vh` }} aria-label="A cybernetic eye. Scroll through the crimson iris and follow a translucent neural pathway toward a distant light.">
      <div className="viewport"><Guard>
        {reduced !== null && <Scene reduced={reduced} finished={finished}
          onFinish={() => setFinished(true)} />}
        {reduced === false && !finished && (
          <button className="skip" aria-label="Skip introduction" title="Skip introduction (Esc)"
            onClick={() => setFinished(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"
              fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M5 5v14l11-7zM19 5v14" />
            </svg>
          </button>
        )}
      </Guard></div>
    </main>
  );
}
