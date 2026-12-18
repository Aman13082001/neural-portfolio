import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Matrix4, Vector3 } from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { eyeSpan, passageProgress, passageSpan } from "./scrollSpan";
import { destination, eyeDepth, length, path, travelDistance } from "./passage/path";

export function useJourney(reduced: boolean) {
  const invalidate = useThree(s => s.invalidate);
  const target = useRef(0);
  const progress = useRef(0);
  const flat = useRef(new Matrix4());
  const perspective = useRef(new Matrix4());
  const aim = useRef(new Vector3());
  const forward = useRef(new Vector3());

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const lenis = reduced ? null : new Lenis({ lerp: .105 });
    const tick = (seconds: number) => lenis?.raf(seconds * 1000);
    if (lenis) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
    }
    function sync(trigger: ScrollTrigger) {
      target.current = trigger.progress * (1 + passageSpan / eyeSpan);
      invalidate();
    }
    const trigger = ScrollTrigger.create({
      start: 0, end: "max", onUpdate: sync, onRefresh: sync,
    });
    sync(trigger);
    return () => {
      trigger.kill();
      gsap.ticker.remove(tick);
      lenis?.destroy();
    };
  }, [invalidate, reduced]);

  function travel(awake: boolean, dt: number) {
    const desired = awake ? target.current : 0;
    progress.current = reduced || Math.abs(desired - progress.current) < .0001
      ? desired : MathUtils.damp(progress.current, desired, 11, dt);
    return progress.current;
  }

  useFrame(({ camera, size }) => {
    const p = Math.min(1, progress.current);
    const flight = passageProgress(progress.current);
    const aspect = size.width / size.height;
    const halfHeight = Math.max(2.25, 3.825 / aspect);
    const turn = MathUtils.smoothstep(p,.4,.8);
    if (flight > 0) {
      const s = travelDistance(flight);
      path.getPointAt(s/length, camera.position);
      path.getPointAt((s+3.8)/length, aim.current);
      // Hold the initial optical axis, then anticipate bends without rolling.
      forward.current.copy(camera.position);
      forward.current.z -= 3.8;
      aim.current.lerp(forward.current, 1-MathUtils.smoothstep(s,0,3.6));
      aim.current.lerp(destination,MathUtils.smoothstep(flight,.81,1));
      camera.lookAt(aim.current);
    } else {
      camera.position.set(.15*turn, -.09*turn, eyeDepth(p));
      camera.quaternion.identity();
    }

    // Both lenses agree on the z=0 plane at the original camera position.
    // Normalize homogeneous w before blending so the first wheel tick has no jump.
    const blend = MathUtils.smoothstep(p,0,.34);
    const slope = MathUtils.lerp(halfHeight/8, Math.max(.56,.46/aspect), turn);
    const near = .012;
    const top = near*slope;
    const far = 24 + 68*MathUtils.smoothstep(p,.82,1);
    flat.current.makeOrthographic(-halfHeight*aspect,halfHeight*aspect,halfHeight,-halfHeight,near,far);
    perspective.current.makePerspective(-top*aspect,top*aspect,top,-top,near,far).multiplyScalar(1/8);
    for (let i=0; i<16; i++) {
      camera.projectionMatrix.elements[i] = MathUtils.lerp(
        flat.current.elements[i], perspective.current.elements[i], blend);
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  });

  return { target, travel, progress };
}
