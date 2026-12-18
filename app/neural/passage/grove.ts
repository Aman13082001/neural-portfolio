import {
  BufferAttribute, BufferGeometry, InstancedBufferAttribute, InterleavedBuffer, InterleavedBufferAttribute,
  InstancedBufferGeometry, PlaneGeometry, type TubeGeometry, Vector3,
} from "three";
import { generator } from "../network";
import { path, destination, length } from "./path";

type Cell = { p: Vector3; radius: number; hue: number; power: number };
const tau = Math.PI*2;

// Write both sides of each ribbon into typed blocks. Avoid growing several
// million-element JS arrays while the eye is loading.
function createRibbons() {
  const stride = 11;
  const blockSize = 4096 * 2 * stride;
  const blocks: Float32Array[] = [];
  const starts: number[] = [];
  let count = 0;

  function pair(first: boolean, p: Vector3, axis: Vector3, radius: number,
    distance: number, hue: number, power: number, signal: number) {
    if (first) starts.push(count);
    let offset = (count * stride) % blockSize;
    if (!offset) blocks.push(new Float32Array(blockSize));
    const block = blocks[blocks.length-1];
    for (let side=-1; side<=1; side+=2) {
      p.toArray(block,offset);
      axis.toArray(block,offset+3);
      block[offset+6] = side*radius;
      block[offset+7] = distance;
      block[offset+8] = hue;
      block[offset+9] = power;
      block[offset+10] = signal;
      offset += stride;
    }
    count += 2;
  }

  function finish() {
    const data = new Float32Array(count*stride);
    blocks.forEach((block,i) => {
      const offset = i*blockSize;
      data.set(block.subarray(0,data.length-offset),offset);
    });
    const indices = new Uint32Array((count/2-starts.length)*6);
    let k = 0;
    for (let i=0; i<starts.length; i++) {
      const end = starts[i+1] ?? count;
      for (let j=starts[i]+2; j<end; j+=2) {
        indices[k++] = j-2; indices[k++] = j-1; indices[k++] = j;
        indices[k++] = j; indices[k++] = j-1; indices[k++] = j+1;
      }
    }
    const buffer = new InterleavedBuffer(data,stride);
    const mesh = new BufferGeometry();
    mesh.setAttribute("position",new InterleavedBufferAttribute(buffer,3,0));
    mesh.setAttribute("axisRadius",new InterleavedBufferAttribute(buffer,4,3));
    mesh.setAttribute("signal",new InterleavedBufferAttribute(buffer,4,7));
    mesh.setIndex(new BufferAttribute(indices,1));
    return mesh;
  }
  return { pair, finish };
}

export function buildGrove(wall: TubeGeometry) {
  const rand = generator(17283);
  const signed = () => 2*rand()-1;
  const noise = () => new Vector3(signed(),signed(),signed());
  const cells: Cell[] = [];
  const ribbons = createRibbons();
  const centers: number[] = [], traits: number[] = [];

  function soma(p: Vector3, r: number, hue: number, power: number, kind = 0) {
    centers.push(p.x,p.y,p.z);
    traits.push(r,hue,power,kind);
  }

  // The lookup is indexed by world depth, so even curved links can be kept
  // outside the passage without searching the entire spline for every point.
  const samples = path.getSpacedPoints(800);
  const axis: Vector3[] = [];
  let cursor = 0;
  for (let i = 0; i <= 1100; i++) {
    while (cursor < samples.length-1 && samples[cursor].z > -i*.05) cursor++;
    axis.push(samples[cursor]);
  }
  function at(z: number) {
    return axis[Math.max(0,Math.min(axis.length-1,Math.round(-z*20)))];
  }
  function clearance(p: Vector3) {
    const c = at(p.z);
    return Math.hypot(p.x-c.x,p.y-c.y);
  }
  function outside(p: Vector3) {
    const d = clearance(p);
    if (!d) p.x += 1.79;
    else if (d < 1.79) {
      const c = at(p.z);
      p.x = c.x + (p.x-c.x)*1.79/d;
      p.y = c.y + (p.y-c.y)*1.79/d;
    }
    return p;
  }

  // Pockets along the two banks leave asymmetric gaps between bright cells.
  for (let i=0; i<42; i++) {
    const z = -2 - i*1.14;
    const angle = i*2.4 + signed()*.6;
    const hue = rand();
    const population = 3 + Math.floor(rand()*5);
    for (let j=0; j<population; j++) {
      const a = angle + signed()*.62;
      const r = j === 0 ? 1.92 + rand()*.7 : 2.42 + rand()*3.6;
      const depth = z + signed()*1.7;
      const c = at(depth);
      const p = new Vector3(c.x + r*Math.cos(a),c.y + r*Math.sin(a),depth);
      const radius = j === 0 ? .16+rand()*.15 : .065+rand()**2*.18;
      const power = (.55+rand()*.55)*(i%5 === 3 ? .42 : 1);
      cells.push({p,radius,power,hue: j ? rand() : hue});
    }
  }
  for (let i=0; i<620; i++) {
    const a = rand()*tau, r = 4.7 + rand()*12;
    const p = new Vector3(r*Math.cos(a),r*Math.sin(a),-rand()*55);
    cells.push({p,radius:.055+rand()*.19,power:.23+rand()*.55,hue:rand()});
  }
  const tangent = new Vector3();
  function strand(points: Vector3[], width: number, start: Cell, end?: Cell) {
    const phase = rand();
    const last = points.length - 1;
    const spark = width > .012 ? 2 : 1;
    for (let j=0; j<=last; j++) {
      const t = j/last;
      const p = points[j];
      tangent.subVectors(points[Math.min(j+1,last)],points[Math.max(0,j-1)]).normalize();
      const foot = start.radius*(1-t)**7 + (end ? end.radius*t**7 : 0);
      const atJunction = j === 0 || (j === last && end !== undefined);
      const radius = width * (.83+.17*Math.sin(18*t+phase*tau)) * (end ? 1 : 1-t) +
        foot*Math.min(atJunction ? .22 : .5, width*26);
      const power = (start.power*(1-t) + (end ? end.power : start.power*.43)*t) *
        (atJunction ? .35 : 1);
      const hue = start.hue + ((end?.hue ?? start.hue)-start.hue)*t;
      ribbons.pair(j === 0,p,tangent,radius,t,hue,power,phase+spark);
      if (j>0 && j<last && rand()<.12) soma(p,.012+rand()*.018,hue,power*.85);
    }
  }
  function fiber(start: Cell, end: Cell) {
    const span = start.p.distanceTo(end.p);
    const count = Math.min(32, 12+Math.floor(span*3));
    const bend = noise().multiplyScalar(span*.17);
    const curl = noise().multiplyScalar(span*.055);
    const points: Vector3[] = [];
    for (let i=0; i<=count; i++) {
      const t = i/count;
      const p = start.p.clone().lerp(end.p,t)
        .addScaledVector(bend, Math.sin(Math.PI*t))
        .addScaledVector(curl, Math.sin(tau*t))
        .addScaledVector(noise(),i === 0 || i === count ? 0 : .012);
      points.push(outside(p));
    }
    const width = .007 + rand()**2*.036;
    strand(points,width,start,end);
    if (width > .022) {
      const twist = noise().multiplyScalar(.063);
      strand(points.map((p,i) => p.clone().addScaledVector(twist, Math.sin(i*.56))),.004,start,end);
      const j = Math.floor(count*.4);
      const branch = noise().multiplyScalar(span*.29);
      const twig = points.slice(j,j+8).map((p,i) =>
        outside(p.clone().addScaledVector(branch,(i/7)**1.4)));
      strand(twig,.011,{...start,radius:.034});
    }
  }

  for (const cell of cells) soma(cell.p,cell.radius,cell.hue,cell.power);
  // Core beacon and its corona share the same instanced quads as the somas.
  soma(destination,.89,.5,1,1);
  const mainCount = traits.length/4;
  for (let i=0; i<cells.length; i++) {
    const a = cells[i];
    const near: { distance: number; id: number }[] = [];
    const limit = clearance(a.p) < 4 ? 3.95 : 7;
    for (let j=0; j<cells.length; j++) {
      const b = cells[j];
      const distance = a.p.distanceToSquared(b.p);
      if (j !== i && distance < limit*limit) near.push({ distance, id: j });
    }
    near.sort((a,b) => a.distance-b.distance);
    for (const { id } of near.slice(0,7)) {
      if (id<i) continue;
      const b = cells[id];
      if (clearance(a.p.clone().lerp(b.p,.5)) > 1.6) fiber(a,b);
    }
    if (a.radius>.115) {
      for (let n=0; n<7; n++) {
        const dir = noise().normalize().multiplyScalar(a.radius*(2+rand()*3));
        const points = Array.from({length:8},(_,i)=>outside(a.p.clone()
          .addScaledVector(dir,i/7).addScaledVector(noise(),i ? a.radius*.18 : 0)));
        strand(points,.013,a);
      }
    }
  }

  // Fine conducting bundles embedded in the membrane. Sample its actual
  // deformed rings, so the impulses follow the same turns and constrictions.
  const { radialSegments, tubularSegments } = wall.parameters;
  const skin = wall.getAttribute("position");
  const ringPoint = new Vector3();
  for (let bundle=0; bundle<6; bundle++) {
    const offset = bundle*tau/6 + signed()*.24;
    for (let k=0; k<5; k++) {
      const phase = rand();
      const width = k === 0 ? .005 : .0015+rand()*.0018;
      const points: Vector3[] = [];
      for (let i=0; i<=tubularSegments; i++) {
        const s = length*i/tubularSegments;
        const a = offset + .13*s + .27*Math.sin(s*.81+offset) +
          .095*Math.sin(2.11*s+offset) + .057*Math.sin(3*s+phase*tau) + .006*signed();
        const sample = ((a/tau+2)%1)*radialSegments;
        const index = i*(radialSegments+1)+Math.floor(sample);
        const p = new Vector3().fromBufferAttribute(skin,index);
        points.push(p.lerp(ringPoint.fromBufferAttribute(skin,index+1),sample%1));
        if (rand()<.052) soma(p,.013+rand()*.017,phase,.75);
      }
      for (let i=0; i<=tubularSegments; i++) {
        tangent.subVectors(points[Math.min(tubularSegments,i+1)],points[Math.max(0,i-1)]).normalize();
        ribbons.pair(i === 0,points[i],tangent,width,length*i/tubularSegments,
          phase,k === 0 ? .92 : .54,3+phase);
      }
    }
  }
  const fibers = ribbons.finish();
  const plane = new PlaneGeometry(2,2);
  const neurons = new InstancedBufferGeometry();
  neurons.setIndex(plane.index);
  neurons.setAttribute("position",plane.attributes.position);
  neurons.setAttribute("center",new InstancedBufferAttribute(new Float32Array(centers),3));
  neurons.setAttribute("traits",new InstancedBufferAttribute(new Float32Array(traits),4));
  const total = traits.length/4;
  neurons.instanceCount = total;
  return { fibers, neurons, mainCount, total };
}
