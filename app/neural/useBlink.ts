import { useRef } from "react";
import { MathUtils } from "three";

const blinkDuration = 2;

export function useBlink() {
  const start = useRef(0);
  const last = useRef(0);
  return function closure(time: number, suspended: boolean) {
    if (suspended) {
      start.current = 0;
      return last.current;
    }
    if (!start.current || time >= start.current + blinkDuration) {
      start.current = (start.current || time) + MathUtils.randFloat(4, 8);
    }
    const phase = (time - start.current) / blinkDuration;
    last.current = MathUtils.smoothstep(phase, 0, .37) - MathUtils.smoothstep(phase, .49, 1);
    return last.current;
  };
}
