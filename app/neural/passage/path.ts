import { CatmullRomCurve3, MathUtils, TubeGeometry, Vector3 } from "three";

import { eyeSpan, passageSpan } from "../scrollSpan";

const approachRate = 2.35;
const focalDepth = -1.8;
export function eyeDepth(progress: number) {
  return 9.8 * Math.exp(-approachRate*progress) + focalDepth;
}

export const path = new CatmullRomCurve3([
  new Vector3(.15, -.09, eyeDepth(1)),
  new Vector3(.15, -.09, -3.5),
  new Vector3(1.6, .45, -7.9),
  new Vector3(1.2, 1.15, -11.6),
  new Vector3(-1.9, -.3, -17),
  new Vector3(-1.75, -1.35, -21),
  new Vector3(.7, -.85, -26),
  new Vector3(2.1, 1.1, -30.5),
  new Vector3(1.15, .85, -35.4),
  new Vector3(-.95, -.35, -40.1),
  new Vector3(-.35, .15, -44),
  new Vector3(1.6, 1.1, -48.5),
], false, "centripetal");
path.arcLengthDivisions = 1200;
export const length = path.getLength();
export const destination = path.getPointAt(1);
const stop = length - 11.5;
const initialSpeed = (eyeDepth(1) - focalDepth) * approachRate * passageSpan / eyeSpan;

// Match the derivative of Phase 1 at entry and ease to rest before the core.
export function travelDistance(f: number) {
  return stop*f - (stop-initialSpeed)*f*(1-f)**6 + stop*(1-f)*f**9;
}

export function makeMembrane() {
  const rings = 560, sides = 64;
  const tube = new TubeGeometry(path, rings, 1, sides, false);
  const positions = tube.getAttribute("position");
  const normals = tube.getAttribute("normal");
  const center = new Vector3();
  const vertex = new Vector3();
  for (let i=0; i<=rings; i++) {
    path.getPointAt(i/rings, center);
    const s = length*i/rings;
    const radius = (1.13 + .11*Math.sin(s*1.03) + .06*Math.cos(s*2.3))
      * (1 - .65*MathUtils.smoothstep(i/rings,.86,1));
    for (let j=0; j<=sides; j++) {
      const a = j*2*Math.PI/sides;
      const index = i*(sides+1)+j;
      const fold = .042*Math.sin(4*a+s*1.83) + .026*Math.cos(7*a-s) + .02*Math.sin(5*s+2*a);
      vertex.fromBufferAttribute(normals,index).multiplyScalar(radius+fold).add(center);
      positions.setXYZ(index,vertex.x,vertex.y,vertex.z);
    }
  }
  tube.computeVertexNormals();
  // Average the duplicated UV seam normals so reflections wrap continuously.
  for (let i=0; i<=rings; i++) {
    const first = i*(sides+1), last = first+sides;
    vertex.fromBufferAttribute(normals,first).add(center.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,vertex.x,vertex.y,vertex.z);
    normals.setXYZ(last,vertex.x,vertex.y,vertex.z);
  }
  return tube;
}
