import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  AdditiveBlending, BackSide, type Side, DoubleSide, Group, MathUtils, Mesh, ShaderMaterial,
} from "three";
import { passageProgress } from "../scrollSpan";
import { length, makeMembrane } from "./path";
import { buildGrove } from "./grove";
import { branchVertex, branchFragment, cellVertex, cellFragment, wallVertex, wallFragment } from "./light";

function buildPassage() {
  const group = new Group();
  const wall = makeMembrane();
  const { neurons, fibers, mainCount, total } = buildGrove(wall);
  const uniforms = {
    clockTime: { value: 0 }, reveal: { value: 0 }, travel: { value: 0 },
    heightPx: { value: 1 }, pathLength: { value: length },
  };
  function material(vertexShader: string, fragmentShader: string, side: Side = DoubleSide) {
    return new ShaderMaterial({
      vertexShader, fragmentShader, uniforms, side, transparent: true,
      depthWrite: false, blending: AdditiveBlending, forceSinglePass: true,
    });
  }

  const links = new Mesh(fibers,material(branchVertex,branchFragment));
  const bodies = new Mesh(neurons,material(cellVertex,cellFragment));
  bodies.frustumCulled = false;
  const membrane = new Mesh(wall,material(wallVertex,wallFragment,BackSide));
  group.add(links,bodies,membrane);
  group.visible = false;

  return {
    group,
    draw(progress: number, dt: number, height: number, economical: boolean) {
      const flight = passageProgress(progress);
      group.visible = flight > 0;
      if (!group.visible) return;
      uniforms.clockTime.value += Math.min(dt,.08);
      uniforms.reveal.value = MathUtils.smoothstep(flight,0,.115);
      uniforms.travel.value = flight;
      uniforms.heightPx.value = height;
      // Minor glints are appended after every structural neuron and the core.
      neurons.instanceCount = economical ? mainCount : total;
    },
    dispose() {
      for (const mesh of [links,bodies,membrane]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

type Props = { progress: RefObject<number>; reduced: boolean };

export function Passage({ progress, reduced }: Props) {
  const passage = useMemo(() => buildPassage(), []);
  const setDpr = useThree(state => state.setDpr);
  const budget = useRef({ frames: 0, seconds: 0, economical: false });
  const renderer = useThree(state => state.gl);
  const camera = useThree(state => state.camera);
  const scene = useThree(state => state.scene);
  useEffect(() => {
    // Compile before the first scroll across the iris.
    void renderer.compileAsync(passage.group, camera, scene);
    return () => passage.dispose();
  }, [passage, renderer, camera, scene]);

  useFrame(({ size, gl, viewport }, delta) => {
    const q = budget.current;
    const ratio = gl.getPixelRatio();
    const limit = viewport.initialDpr;
    // Measure sustained frame time rather than relying on the GPU model string.
    if (progress.current <= 1 || reduced) {
      if (ratio !== limit) setDpr(limit);
      q.economical = false;
      q.frames = q.seconds = 0;
    } else if (delta > 0 && delta < .25) {
      q.seconds += delta;
      if (++q.frames >= 75) {
        const fps = q.frames / q.seconds;
        if (fps < 43) {
          q.economical = true;
          if (ratio > .8) setDpr(Math.max(.8,ratio-.25));
        } else if (fps > 57 && ratio === limit) {
          q.economical = false;
        }
        q.frames = q.seconds = 0;
      }
    }
    passage.draw(progress.current, reduced ? 0 : delta, size.height*ratio, q.economical);
  });
  return <primitive object={passage.group} />;
}
