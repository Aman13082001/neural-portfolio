import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

import { createActivity, type Link, type Strand } from "./activity";

export function generator(seed: number) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function geometry(vertices: number[], data: number[]) {
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(vertices, 3))
    .setAttribute("signal", new Float32BufferAttribute(data, 3));
}

export function growNetwork() {
  const layers: Link[][] = [[], [], [], []];
  const strand = (): Strand => ({ indices: [], distances: [], length: 0 });
  const rand = generator(826);
  const signed = () => rand() * 2 - 1;
  const noise = () => new Vector3(signed(), signed(), signed());
  const lines: number[] = [], colors: number[] = [], cells: number[] = [], lights: number[] = [];
  function cell(p: Vector3, hue: number, power: number, diameter: number) {
    cells.push(...p.toArray());
    lights.push(hue, power, diameter);
  }
  function edge(a: Vector3, b: Vector3, hue: number, power: number) {
    lines.push(...a.toArray(), ...b.toArray());
    colors.push(hue, power, 0, hue, power, 0);
  }

  // Subdivide bent fibers, with finer lateral offshoots at each scale.
  function grow(a: Vector3, b: Vector3, hue: number, light: number, level: number, route?: Strand) {
    if (!level) {
      if (route) {
        const first = lines.length / 3;
        route.indices.push(first, first+1);
        route.distances.push(route.length);
        route.length += a.distanceTo(b);
        route.distances.push(route.length);
      }
      edge(a,b,hue,light * (.55 + rand()*.8));
      if (rand() < .09) cell(a,hue,light*1.7,.015 + rand()*.047);
      return;
    }
    const length = a.distanceTo(b);
    const mid = a.clone().lerp(b,.5).addScaledVector(noise(),length*.09);
    if (level > 1 && rand() < .42) {
      const tip = mid.clone().lerp(b,.54).addScaledVector(noise(),length*.29);
      grow(mid,tip,hue,light*.57,level-1);
      cell(tip,hue,light,.039);
    }
    grow(a,mid,hue,light,level-1,route);
    grow(mid,b,hue,light,level-1,route);
  }

  // Distinct focal planes prevent the back of the iris from overpowering its surface.
  let innerFiber = 0, innerCell = 0;
  for (let layer = 0; layer < 4; layer++) {
    const inside = layer === 3;
    if (inside) {
      const center = new Vector3(0,0,.39);
      cell(center,0,2.2,1.06);
      for (let i=0; i<152; i++) {
        const t = rand()*Math.PI*2;
        const r = .1 + rand()**2*.47;
        const p = new Vector3(r*Math.cos(t),r*Math.sin(t),.36+signed()*.15);
        grow(center,p,0,.22+rand()*.56,4);
        cell(p,0,.8,.016+rand()*.07);
      }
      // Append a volume behind the original iris without changing its seeded anatomy.
      innerFiber = lines.length / 3;
      innerCell = cells.length / 3;
    }
    const power = [1,.35,.16,.83][layer];
    const nodes: Vector3[] = [];
    const count = [66,122,215,540][layer];
    for (let n = 0; n < count; n++) {
      const angle = n*2.39996 + layer + signed()*.14;
      if (inside) {
        const radius = 1.68 * rand() ** .75;
        nodes.push(new Vector3(radius*Math.cos(angle),radius*Math.sin(angle), .15 - rand()*3.86));
        continue;
      }
      const r = 1.55 * Math.sqrt((n+1)/count) + signed()*.065;
      const z = (.3-layer*.34) + .46*Math.sqrt(Math.max(0,1-r*r/2.56)) + signed()*.12;
      nodes.push(new Vector3(r*Math.cos(angle),r*Math.sin(angle),z));
    }
    const ids: number[] = [];
    nodes.forEach((p,i) => {
      const blue = rand() < .25;
      const hue = blue ? 1 : rand()*.08;
      const size = (.19 + rand()**2*.42) * (inside ? .55 : layer ? .46 : 1);
      ids.push(cells.length / 3);
      cell(p,hue,power*1.45,size);
      const near = nodes.map((q,j) => ({q,j,d:p.distanceToSquared(q)}))
        .sort((a,b) => a.d-b.d).slice(1,7);
      for (const {q,j} of near) {
        if (j < i) continue;
        const tint = rand() < .28 ? 1 : hue;
        const strands = Array.from({ length: inside ? 2 : 4 }, strand);
        layers[layer].push({ from: i, to: j, strands });
        grow(p,q,tint,power*.7,4,strands[0]);
        for (let k = 0; k < (inside ? 1 : 3); k++) {
          const bend = p.clone().lerp(q,.5).addScaledVector(noise(),.085);
          grow(p,bend,tint,power*.21,3,strands[k+1]);
          grow(bend,q,tint,power*.21,3,strands[k+1]);
        }
      }
      for (let n=0; n<12; n++) {
        const tip = p.clone().addScaledVector(noise(),.15);
        grow(p,tip,hue,power*.37,2);
      }
    });
    // Resolve local node indices after all intervening branch tips are generated.
    for (const link of layers[layer]) {
      link.from = ids[link.from];
      link.to = ids[link.to];
    }
  }
  const fibers = geometry(lines, colors);
  const neurons = geometry(cells, lights);
  return { fibers, neurons, innerFiber, innerCell, ...createActivity(fibers, neurons, layers) };
}
