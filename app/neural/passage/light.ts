// The base hue is anchored in space. Cooler light is visible ahead of
// the camera while the cells next to it still reflect the warmer region.
const field = /* glsl */ `
uniform float clockTime, reveal;
varying vec3 tint;
varying float intensity;
vec3 spectrum(float depth, float seed) {
  float shift = seed-.5;
  float band = depth + shift*11.;
  vec3 hot = mix(vec3(1.,.035,.073), vec3(1.,.49,.085),
    smoothstep(4.,17.,band)*smoothstep(.32,.83,seed));
  vec3 violet = mix(vec3(.51,.11,1.),vec3(1.,.16,.56),seed);
  vec3 cool = mix(vec3(.035,.61,1.),vec3(.36,.12,1.),smoothstep(.35,.91,seed));
  return mix(mix(hot,violet,smoothstep(12.,28.,band)),cool,smoothstep(24.,43.,band));
}
float falloff(float distanceToEye) {
  return reveal*smoothstep(.3,1.9,distanceToEye)*exp(-.072*max(distanceToEye-4.,0.));
}
`;

export const branchVertex = field + /* glsl */ `
attribute vec4 axisRadius;
attribute vec4 signal;
varying vec3 span;
varying float phase;
uniform float heightPx;
void main(){
  vec4 eye = modelViewMatrix * vec4(position,1.);
  vec3 axis = mat3(modelViewMatrix)*axisRadius.xyz;
  vec3 side = normalize(cross(axis,eye.xyz));
  float halfPixel = max(.0,-eye.z)*.125/(heightPx*projectionMatrix[1][1]);
  float width = abs(axisRadius.w);
  float radius = max(.000001,max(width,halfPixel));
  eye.xyz += side * sign(axisRadius.w)*radius;
  gl_Position = projectionMatrix*eye;
  float seed = fract(signal.w);
  phase = seed*9. - clockTime*(.47+.24*seed);
  if(signal.w >= 3.) {
    phase = 4.*seed - clockTime*1.35;
  }
  span = vec3(sign(axisRadius.w),signal.x,signal.w);
  intensity = signal.z * falloff(-eye.z) * width/radius;
  tint = spectrum(-position.z,signal.y);
}
`;

export const branchFragment = /* glsl */ `
varying vec3 span, tint;
varying float intensity, phase;
void main(){
  float side = span.x;
  float u = span.y;
  float wave = sin(u*15.+span.z*62.);
  float spark = abs(fract((phase+u)*.25)-.5)*4.;
  float pulse = exp(-spark*spark*185.);
  bool conduit = span.z >= 3.;
  if(conduit) {
    float arrival = fract((phase+.5*u)*.25+.5)-.5;
    pulse = exp(-arrival*arrival*1200.);
  } else {
    // Ease the charge into the soma. Keep its bright center off the ribbon edges.
    pulse *= smoothstep(.0,.135,min(u,1.-u))*(.32+.96*exp(-8.*side*side));
  }
  float rim = pow(abs(side),4.);
  float shine = max(0.,1.-abs(side-.45*wave-.22)*3.8);
  float base = .095+.084*wave+.49*rim + .23*shine*shine;
  if(conduit) base = .28 + .16*wave;
  vec3 light = tint*(base+pulse*1.22) + vec3(1.,.79,.9)*(.09*shine*shine+.67*pulse);
  float fade = smoothstep(.0,.34,1.-abs(side));
  gl_FragColor = vec4(light*intensity*(.21+.79*fade),1.);
}
`;

export const cellVertex = field + /* glsl */ `
attribute vec3 center;
attribute vec4 traits;
varying vec2 local;
varying float seed, beacon;
uniform float travel;
void main(){
  vec4 eye = modelViewMatrix*vec4(center,1.);
  local = position.xy;
  seed = traits.y;
  beacon = traits.w;
  tint = spectrum(-center.z,seed);
  intensity = falloff(-eye.z)*traits.z;
  float radius = traits.x*5.;
  if (beacon>.5) {
    intensity = reveal*(.32+.68*smoothstep(.15,.99,travel));
    radius *= 1.43;
  }
  eye.xy += position.xy*radius;
  gl_Position = projectionMatrix*eye;
}
`;

export const cellFragment = /* glsl */ `
varying vec2 local;
varying vec3 tint;
varying float intensity, seed, beacon;
uniform float clockTime;
void main(){
  float r = length(local);
  float angle = atan(local.y,local.x);
  float ripple = .09*sin(angle*5.+seed*70.)+.14*sin(angle*3.+seed*32.);
  float d = r*(1.+ripple);
  float flicker = .90+.10*sin(2.1*clockTime+seed*315.);
  float sharp = 1.-smoothstep(.02,.105,d);
  float haze = exp(-5.6*r)*.52 + exp(-19.*d);
  float corona = pow(.5+.5*cos(angle*13.+sin(angle*7.+seed*16.)*2.+r*14.),4.);
  haze += corona*.36*exp(-8.*d);
  float shell = exp(-85.*abs(d-.153))*(.4+.35*sin(7.*angle+seed*74.));
  vec3 light = tint*(haze+shell+sharp) + vec3(1.,.83,.91)*sharp*1.55;
  light += vec3(1.,.54,.42)*.22*exp(-130.*abs(local.y)-7.*abs(local.x));
  if(beacon>.5){
    float swirl = d+.017*sin(8.*angle-26.*r+clockTime*.74);
    float corona = .5+.5*cos(123.*swirl+clockTime);
    light = vec3(.31,.19,1.)*exp(-4.6*r)*1.4;
    light += vec3(.84,.34,1.)*exp(-8.*r)*(1.4+corona*corona);
    light += vec3(1.,.86,.75)*(1.-smoothstep(.036,.133,r));
    light += vec3(.92,.73,1.)*.28*exp(-96.*abs(local.y)-3.*abs(local.x));
  }
  gl_FragColor = vec4(light*flicker*intensity*(1.-smoothstep(.72,1.,r)),1.);
}
`;

export const wallVertex = field + /* glsl */ `
varying vec2 coord;
varying vec3 eye, n;
uniform float pathLength;
void main(){
  coord = vec2(uv.x*pathLength,uv.y*6.2831853);
  vec4 v = modelViewMatrix*vec4(position,1.);
  eye = -v.xyz;
  n = normalMatrix*normal;
  intensity = reveal*smoothstep(.12,.95,eye.z)*exp(-.062*max(0.,eye.z-4.));
  tint = spectrum(-position.z,.46+.39*sin(2.*coord.y+coord.x*.52));
  gl_Position = projectionMatrix*v;
}
`;

export const wallFragment = /* glsl */ `
uniform float clockTime;
varying vec3 tint, eye, n;
varying vec2 coord;
varying float intensity;
void main(){
  float s = coord.x, a = coord.y;
  vec3 normal = normalize(n);
  vec3 ray = normalize(eye);
  float incidence = abs(dot(normal,ray));
  float grazing = pow(1.-min(1.,incidence),3.);
  float seam = s*.73 + .064*sin(3.*a+s*.7) + .064*sin(2.37*s-a) + .014*sin(6.*a-s);
  float edge = abs(fract(seam+.5)-.5);
  float aa = max(.003,fwidth(seam)*.6);
  float ring = 1.-smoothstep(.002,.007+aa,edge);
  float segment = pow(max(0.,1.-edge*2.),6.);
  float wisps = a+.27*sin(1.44*s+2.*a)+.08*sin(2.73*s-4.*a);
  float stripe = sin(7.*wisps+1.1*s+.16*sin(13.*a+5.*s));
  float grain = .5+.5*sin(164.*wisps+19.*s+3.*sin(23.*a+5.*s));
  float vein = pow(max(0.,stripe),46.);
  float flow = abs(fract((s-clockTime*2.75+.21*sin(3.*a+s))*.125+.5)-.5);
  float pulse = exp(-flow*flow*1250.);
  float sparkle = .5+.5*sin(4.*a+1.2*s+sin(7.*a));
  vec3 reflected = reflect(ray,normal);
  float highlight = pow(max(0.,dot(reflected,normalize(vec3(-.6,.78,.48)))),18.);
  float opposite = pow(max(0.,dot(reflected,normalize(vec3(.82,-.74,.18)))),11.);
  float gloss = (highlight+opposite)*(.24+.15*vein+.09*stripe);
  vec3 glass = tint*(.042+.37*grazing+.127*segment+.105*vein+gloss);
  glass *= .89+.21*grain;
  glass += vec3(.55,.71,1.)*(.21*grazing+.51*gloss);
  vec3 thread = mix(tint,vec3(1.,.68,.49),.32);
  float conductor = (.14+.86*sparkle*sparkle);
  glass += thread*conductor*(ring*.88+.21*exp(-26.*edge));
  float lip = exp(-abs(edge-.019)*180.);
  glass += vec3(.86,.58,.52)*lip*conductor*.25;
  glass += mix(tint,vec3(1.),.26)*pulse*(.18+.66*vein+.48*ring)*conductor;
  gl_FragColor = vec4(glass*intensity,1.);
}
`;
