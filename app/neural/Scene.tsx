import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, DoubleSide, Group, MathUtils, ShaderMaterial } from "three";
import { Passage } from "./passage/Passage";
import { pivotDepth, useGaze } from "./useGaze";
import { useJourney } from "./useJourney";
import { useBlink } from "./useBlink";
import { housing } from "./housing";
import { growNetwork } from "./network";
import { casing, fiber, socket, synapse, vertex } from "./shaders";

type Playback = { finished: boolean; reduced: boolean; onFinish: () => void };
const duration = 6.6;

function Eye({ finished, reduced, onFinish }: Playback) {
  const { pivot, inverseIris, gaze } = useGaze();
  const closure = useBlink();
  const original = useRef<Group>(null);
  const { target, travel, progress } = useJourney(reduced);
  const freedom = useRef(1);
  const idleTime = useRef(0);
  const { size, viewport } = useThree();
  const scale = Math.min(size.width / 7.65, size.height / 4.5);
  const { fibers, neurons, innerFiber, innerCell, advance, schedule } = useMemo(() => growNetwork(), []);
  useEffect(() => () => schedule.dispose(), [schedule]);
  const shell = useMemo(() => housing(), []);
  const intro = useRef(0);
  const elapsed = useRef(0);
  const iris = useRef<ShaderMaterial>(null);
  const lids = useRef<ShaderMaterial>(null);
  const axons = useRef<ShaderMaterial>(null);
  const cells = useRef<ShaderMaterial>(null);
  useFrame(({ invalidate }, delta) => {
    const dt = Math.min(delta,.1);
    if (finished || reduced) intro.current = duration;
    else if (intro.current < duration) {
      intro.current = Math.min(duration, intro.current + dt * (target.current > 0 ? 6 : 1));
      if (intro.current === duration) onFinish();
    }
    const t = intro.current;
    const awake = t === duration;
    if (awake && !reduced) elapsed.current += dt;
    const position = travel(awake, dt);
    const p = Math.min(1, position);
    // Cull the entire eye once even the deepest iris fibers are behind the camera.
    const eyeVisible = position < 1.6;
    if (original.current) original.current.visible = eyeVisible;
    if (!eyeVisible) {
      if (!reduced) invalidate();
      return;
    }
    const centering = target.current > 0 || p > .001;
    freedom.current = MathUtils.damp(freedom.current, centering ? 0 : 1, 6, dt);
    const free = Math.min(freedom.current, 1 - MathUtils.smoothstep(p,0,.22));
    if (awake && !reduced && !centering) idleTime.current += dt;
    const time = advance(reduced ? 0 : dt, p);
    gaze(awake ? idleTime.current : t, awake, dt, reduced, free);

    if (iris.current) {
      iris.current.uniforms.wake.value = t;
      iris.current.uniforms.journey.value = p;
    }
    if (lids.current) {
      lids.current.uniforms.wake.value = t;
      lids.current.uniforms.blink.value = reduced ? 0 : awake
        ? closure(idleTime.current, centering) * free : 1 - MathUtils.smoothstep(t,1.35,3.85);
      // Six seconds from full brightness through 40% and back.
      lids.current.uniforms.lidGlow.value = .7 + .3 * Math.cos(elapsed.current * Math.PI / 3);
    }
    if (axons.current) {
      axons.current.uniforms.activityTime.value = time;
      axons.current.uniforms.wake.value = t;
      axons.current.uniforms.journey.value = p;
    }
    if (cells.current) {
      cells.current.uniforms.activityTime.value = time;
      cells.current.uniforms.wake.value = t;
      cells.current.uniforms.journey.value = p;
    }
    if (!reduced) invalidate();
  }, -1);
  const uniforms = { journey: { value: 0 }, wake: { value: 0 }, pixels: { value: scale * viewport.dpr }, activityTime: { value: 0 }, schedule: { value: schedule } };
  const luminous = {
    uniforms, vertexShader: vertex, transparent: true,
    blending: AdditiveBlending, depthWrite: false,
  };
  return (
    <>
      <Passage progress={progress} reduced={reduced} />
      <group ref={original}>
        <mesh position-z={.39} renderOrder={-1}>
          <planeGeometry args={[6.08, 3]} />
          <shaderMaterial ref={iris} vertexShader={vertex} fragmentShader={socket} depthWrite={false} uniforms={{ journey: { value: 0 }, wake: { value: 0 }, inverseIris: { value: inverseIris.current } }} />
        </mesh>
        <mesh geometry={shell}>
          <shaderMaterial ref={lids} vertexShader={vertex} fragmentShader={casing}
            defines={{ LID: 1 }} uniforms={{ wake: { value: 0 }, lidGlow: { value: 1 }, blink: { value: 0 } }} side={DoubleSide} />
        </mesh>
        <group ref={pivot} position-z={-pivotDepth}>
          <group position-z={pivotDepth}>
            <lineSegments geometry={fibers}>
              <shaderMaterial ref={axons} {...luminous} defines={{ NEURAL: 1, INTERIOR: innerFiber }} fragmentShader={fiber} />
            </lineSegments>
            <points geometry={neurons}>
              <shaderMaterial ref={cells} {...luminous} defines={{ NEURAL: 1, INTERIOR: innerCell }} fragmentShader={synapse} />
            </points>
          </group>
        </group>
      </group>
    </>
  );
}

export default function Scene(props: Playback) {
  return (
    <Canvas camera={{ position: [0,0,8], near: .012, far: 24 }}
      frameloop="demand" dpr={[1,2]} gl={{ antialias: true, alpha: false }}>
      <Eye {...props} />
    </Canvas>
  );
}
