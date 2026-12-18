import { BufferAttribute, BufferGeometry, DataTexture, FloatType, RGFormat } from "three";

export type Strand = { indices: number[]; distances: number[]; length: number };
export type Link = { from: number; to: number; strands: Strand[] };
type Pulse = { link: Link; destination: number; end: number; hops: number };

// Each connection has a texel with departure and arrival times. Neurons
// use a texel each too. Slot zero is reserved for unlit side branches.
export function createActivity(fibers: BufferGeometry, neurons: BufferGeometry,
  layers: Link[][]) {
  const routes = new BufferAttribute(new Float32Array(fibers.getAttribute("position").count*2), 2);
  const nodes = new BufferAttribute(new Float32Array(neurons.getAttribute("position").count*2), 2);
  fibers.setAttribute("route", routes);
  neurons.setAttribute("route", nodes);
  const slots = new Map<Link, number>();
  let slot = 1;
  const adjacent = new Map<number, Link[]>();
  for (const layer of layers) {
    for (const link of layer) {
      slots.set(link, slot);
      for (const { indices, distances, length } of link.strands) {
        for (let i = 0; i < indices.length; i++) {
          routes.setXY(indices[i],slot,distances[i]/length);
        }
      }
      slot++;
      for (const node of [link.from, link.to]) {
        if (!adjacent.has(node)) {
          nodes.setX(node, slot++);
          adjacent.set(node, []);
        }
        adjacent.get(node)!.push(link);
      }
    }
  }
  const height = Math.ceil(slot/64);
  const times = new Float32Array(64*height*2).fill(-10);
  const schedule = new DataTexture(times,64,height,RGFormat,FloatType);
  schedule.needsUpdate = true;

  const active: Pulse[] = [];
  let time = 0;
  let next = 0;
  function launch(link: Link, source: number, hops: number) {
    if (active.length >= 13 || active.some(pulse => pulse.link === link)) return;
    const forward = source === link.from;
    const destination = forward ? link.to : link.from;
    const duration = .21 + link.strands[0].length * (.44 + Math.random()*.36);
    const end = time + duration;
    const node = nodes.getX(destination)*2;
    if (times[node] > time - .55) return;
    const route = slots.get(link)!*2;
    times[route] = forward ? time : end;
    times[route+1] = forward ? end : time;
    times[node] = times[node+1] = end;
    schedule.needsUpdate = true;
    active.push({ link, destination, end, hops });
  }

  function advance(delta: number, progress: number) {
    time += Math.min(delta, .1);
    for (let i = active.length - 1; i >= 0; i--) {
      const { link, destination, end, hops } = active[i];
      if (time < end) continue;
      active.splice(i, 1);
      if (!hops) continue;
      const choices = adjacent.get(destination)!.filter(edge => edge !== link);
      const branches = hops === 2 ? 2 : 1;
      for (let j = 0; j < branches && choices.length; j++) {
        const [edge] = choices.splice(Math.floor(Math.random()*choices.length), 1);
        launch(edge, destination, hops - 1);
      }
    }
    if (time >= next) {
      const roll = Math.random();
      const deep = Math.random() < Math.min(1, Math.max(0, (progress-.3)*2));
      const layer = layers[deep ? 3 : roll < .7 ? 0 : roll < .92 ? 1 : 2];
      const link = layer[Math.floor(Math.random()*layer.length)];
      launch(link, Math.random() < .5 ? link.from : link.to, Math.random() < .12 ? 2 : 0);
      next = time + .055 + Math.random()*.105;
    }
    return time;
  }
  return { schedule, advance };
}
