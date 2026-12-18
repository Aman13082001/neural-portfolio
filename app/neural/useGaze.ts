import { useEffect, useRef } from "react";
import { Group, MathUtils, Matrix3, Vector2 } from "three";

export const pivotDepth = 1.55;
const coreDepth = .39;
const yawLimit = MathUtils.degToRad(14);
const pitchLimit = MathUtils.degToRad(9);
const { randFloat, clamp } = MathUtils;

export function useGaze() {
  const pivot = useRef<Group>(null);
  const inverseIris = useRef(new Matrix3());
  const motion = useRef({
    cursor: new Vector2(), present: false, focus: new Vector2(), target: new Vector2(),
    lead: new Vector2(), angles: new Vector2(), nextLook: 0, nextAdjustment: 0,
    nextVisitor: 0, speed: 12, side: 0,
  });

  useEffect(() => {
    const state = motion.current;
    function remember(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      state.present = true;
      state.cursor.set(
        yawLimit * clamp(2*event.clientX/window.innerWidth-1, -1, 1),
        pitchLimit * clamp(2*event.clientY/window.innerHeight-1, -1, 1),
      );
    }
    function leave() { state.present = false; }
    window.addEventListener("pointermove", remember);
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      window.removeEventListener("pointermove", remember);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
    };
  }, []);

  function gaze(time: number, awake: boolean, delta: number, reduced: boolean, freedom: number) {
    const group = pivot.current;
    if (!group) return;
    const state = motion.current;
    const { focus, target, lead, angles } = state;
    if (reduced) {
      angles.set(0,0);
      lead.set(0,0);
      target.set(0,0);
      state.nextLook = 0;
    } else if (!awake) {
      // Two short exploratory looks, then make eye contact.
      if (!state.side) state.side = Math.random() < .5 ? 1 : -1;
      if (time < 4.65 || time >= 6.02) target.set(0,0);
      else if (time < 5.34) target.set(.128*state.side,-.052);
      else target.set(-.094*state.side,.024);
    } else if (!state.nextLook) {
      focus.set(0,0);
      target.set(0,0);
      state.nextLook = time + randFloat(1.3,2.5);
      state.nextAdjustment = time + 1;
      state.nextVisitor = time + randFloat(5,10);
    } else if (time >= state.nextLook) {
      if (state.present && time >= state.nextVisitor) {
        // Sample once per glance. Further pointer motion never steers this fixation.
        focus.copy(state.cursor);
        state.nextVisitor = time + randFloat(11,23);
        state.nextLook = time + randFloat(.95,1.75);
      } else {
        const direction = randFloat(0,Math.PI*2);
        const reach = Math.random() < .24 ? randFloat(0,.16) : randFloat(.34,.85);
        focus.set(yawLimit*reach*Math.cos(direction), pitchLimit*reach*Math.sin(direction));
        state.nextLook = time + randFloat(2.1,5.2);
      }
      target.copy(focus);
      state.speed = randFloat(11,18);
      state.nextAdjustment = time + randFloat(.7,1.6);
    } else if (time >= state.nextAdjustment) {
      target.set(clamp(focus.x + randFloat(-.011,.011),-yawLimit,yawLimit),
        clamp(focus.y + randFloat(-.007,.007),-pitchLimit,pitchLimit));
      state.nextAdjustment = time + randFloat(.85,2.1);
    }

    const step = Math.min(delta, .05) * state.speed;
    const decay = Math.exp(-step);
    angles.multiplyScalar(decay).addScaledVector(lead, step*decay)
      .addScaledVector(target, 1-(1+step)*decay);
    lead.lerp(target, 1-decay);

    group.rotation.set(angles.y * freedom, angles.x * freedom, 0, "YXZ");
    group.updateMatrix();
    const m = group.matrix.elements;
    const depth = pivotDepth + coreDepth;
    inverseIris.current.set(
      m[0], m[4], depth*m[8],
      m[1], m[5], depth*m[9],
      0, 0, 1,
    ).invert();
  }
  return { pivot, inverseIris, gaze };
}
