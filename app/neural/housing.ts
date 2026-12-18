import { Float32BufferAttribute, MathUtils, Vector3 } from "three";
import { geometry } from "./network";

function rim(t: number, d: number) {
  const u = Math.cos(t), v = Math.sin(t);
  const height = v > 0 ? 1.25 : 1.13;
  return new Vector3(
    (2.96 + d*1.11)*u,
    .21*u + (height*Math.abs(v)**.69 + d)*v + .068*Math.sin(4*t) + d*.12*Math.sin(5*t),
    1.1 + .19*v*v - .32*d + .042*Math.sin(d*33+2*t) + .022*Math.sin(d*79),
  );
}

export function housing() {
  const pos: number[] = [], info: number[] = [], indices: number[] = [];
  const closure: number[] = [];
  function quad(a: number, width: number) {
    indices.push(a,a+1,a+width, a+1,a+width+1,a+width);
  }
  for (let j=0; j<=120; j++) {
    const d = j/100;
    for (let i=0; i<=480; i++) {
      const t = Math.PI*2*i/480;
      const point = rim(t,d);
      pos.push(...point.toArray());

      // Fit the two lips to one contact curve at each x. The rim travels
      // intact while the flexible panels behind it unfold from the housing.
      const u = MathUtils.clamp(point.x / 2.96, -1, 1);
      const angle = Math.acos(u);
      const upper = rim(angle, 0);
      const lower = rim(-angle, 0);
      const lip = i <= 240 ? upper : lower;
      const offset = d === 0 ? 0 : point.y - lip.y;
      const weight = 1 - MathUtils.smoothstep(Math.abs(offset), .105, .54);
      const contact = MathUtils.lerp(lower.y, upper.y, .145);
      const arch = 1-u*u;
      closure.push(
        MathUtils.lerp(point.y, contact + offset, weight),
        point.z + (1.1 + .29*arch - lip.z)*weight,
        arch*weight,
      );
      info.push(t,d,0);
      if (i && j) quad(j*481+i-482,481);
    }
  }

  const casing = geometry(pos,info);
  casing.setAttribute("closed", new Float32BufferAttribute(closure, 3));
  casing.setIndex(indices);
  casing.computeVertexNormals();
  return casing;
}
