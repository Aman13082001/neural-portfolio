export const vertex = /* glsl */ `
attribute vec3 signal;
#ifdef LID
attribute vec3 closed;
uniform float blink;
#endif
#ifdef NEURAL
attribute vec2 route;
uniform sampler2D schedule;
uniform float journey;
uniform float wake;
uniform float activityTime;
varying float age;
#endif
varying vec3 data, world, norm;
uniform float pixels;
void main(){
  #ifdef NEURAL
  int id = int(route.x);
  vec2 times = texelFetch(schedule,ivec2(id % 64,id / 64),0).rg;
  age = activityTime - mix(times.x,times.y,route.y);
  #endif
  data = signal;
  #ifdef NEURAL
  // The core comes online first. Use local 3D radius so the wave follows the gaze.
  if (wake < 4.65) {
    float arrival = 2.82 + .67*min(length(position.xy),1.7) + .13*abs(position.z);
    data.y *= signal.z > 1. ? smoothstep(2.25,3.1,wake)
                            : smoothstep(arrival,arrival+.53,wake);
  }
  #endif
  world = position;
  norm = normal;
  #ifdef LID
  // Roll forward over the convex iris, with most travel in the upper lid.
  world.yz = mix(position.yz, closed.xy, blink);
  world.z += closed.z * sin(blink*3.14159265) * (signal.x < 3.14159265 ? .24 : .045);
  #endif
  vec4 view = modelViewMatrix * vec4(world,1.);
  gl_Position = projectionMatrix * view;
  #ifdef NEURAL
  float pulse = signal.z > 1. ? .046*sin(activityTime*2.7) : 0.;
  float distanceToEye = -view.z;
  float nearFade = smoothstep(.075,.36,distanceToEye);
  float magnification = 1./max(.001,gl_Position.w);
  if (gl_VertexID >= INTERIOR) {
    float reveal = smoothstep(.29,.61,journey);
    float attenuation = exp(-.58*max(0.,distanceToEye-.9));
    data.y *= reveal * attenuation;
    if (reveal == 0.) gl_Position = vec4(2.,2.,2.,1.);
  }
  data.y *= nearFade;
  float size = min(4.6,pow(magnification,.64));
  gl_PointSize = clamp(signal.z * pixels * size * (1. + pulse),1.,360.);
  // WebGL clips a point as soon as its center leaves the frustum.
  // Feather approaching sprites before their halo can pop off screen.
  if (signal.z > 0. && journey > .1) {
    vec2 ndc = abs(gl_Position.xy) * magnification;
    float edge = 1. - max(ndc.x,ndc.y);
    data.y *= mix(1.,smoothstep(0.,.11,edge),smoothstep(.1,.33,journey));
  }
  #endif
}
`;

const common = /* glsl */ `
varying vec3 data, world, norm;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float spot(float x,float width) { return exp(-x*x/(width*width)); }
float grid(float p,float w) { return 1.-smoothstep(w,w+.024,abs(fract(p)-.5)); }
vec3 red = vec3(1.,.032,.065);
vec3 ice = vec3(.34,.65,1.);
vec3 energy(float hue) { return mix(red,ice,hue); }
`;

export const casing = common + /* glsl */ `
uniform float lidGlow;
uniform float wake;
uniform float blink;
void main(){
  float t = data.x, d = data.y;
  vec3 n = normalize(norm);
  if(n.z < 0.) n = -n;
  vec3 surface = normalize(cross(dFdx(world),dFdy(world)));
  n = normalize(mix(n,surface,blink));
  float grain = hash(floor(world.xy*490.));
  float side = cos(t);
  float strip = floor(d*24.);
  float a = t*9.55 + strip*.13;
  float block = hash(vec2(floor(a),strip));
  float scratches = hash(vec2(floor(d*560.),floor(a*2.)));
  vec3 r = reflect(vec3(0.,0.,-1.),n);
  float cold = spot(side-.66,.38) + .32*spot(side+.87,.16);
  float warm = .17+.8*spot(side+.55,.35)+.29*spot(side-.78,.31);
  float glint = spot(r.y-.48,.23)+.26*spot(r.y+.67,.125);
  float spec = spot(r.x-.2,.38)*glint;
  float power = smoothstep(.12,1.68,wake);
  float metal = smoothstep(.84,2.3,wake);
  vec3 emission = red * lidGlow * power;
  vec3 light = ice*cold*metal + emission*warm;
  vec3 c = (.018+spec*.41 + .17*glint)*light;
  c += metal*(.014+.065*cold)*vec3(.51,.63,.85);
  float edges = grid(a,.013) + grid(d*24.,.021);
  c *= (.42+block*.67)*(.65+grain*.38+scratches*.24);
  c *= 1.-.76*min(1.,edges);
  c += light*.25*grid(a+.043,.012)*block;
  c *= .4+.6*smoothstep(.18,.25,abs(sin(14.*d)));
  // Segmented inlays, vent cuts and etched copper tracks.
  float leds = spot(d-.021,.007)+spot(d-.153,.006)+spot(d-.485,.009)+spot(d-.77,.004);
  float mask = step(.43,hash(vec2(floor(t*27.),floor(d*9.))));
  c += emission*leds*(.16+mask*1.25)*(.4+grain*.7);
  c += emission*mask*(.27*spot(d-.15,.052)+.28*spot(d-.49,.055));
  c += vec3(1.,.72,.65)*power*lidGlow*leds*mask*step(.84,block);
  c += emission*block*grid(t*129.,.19)*spot(d-.54,.027)*step(.68,block);
  c += light*spot(d-.043,.011)*(.45+.46*grain);
  c += (emission*.43+ice*cold*metal)*exp(-d*14.);
  float reflection = spot(side-.59,.27)*spot(d-.32,.13) + spot(side-.38,.36)*spot(d-.098,.058);
  c += metal * ice * reflection * (.16+grain*.16+block*.32) * (1.-.8*min(edges,1.));
  c += metal*ice*cold*spot(d-.067,.013)*.86;
  c *= 1.-smoothstep(.29,1.04,d);
  gl_FragColor = vec4(c,1.);
}
`;

export const socket = common + /* glsl */ `
uniform mat3 inverseIris;
uniform float journey;
uniform float wake;
void main(){
  vec2 p = (inverseIris * vec3(world.xy,1.)).xy;
  float r = length(p);
  float t = atan(p.y,p.x);
  float grain = hash(floor(p*511.));
  float panel = hash(vec2(floor(r*15.),floor(t*16.)));
  float right = spot(t-.37,.24) + .55*spot(t+.39,.34);
  float shadow = 1.-smoothstep(1.46,3.,r);
  // A broad, faint reflection on black with a narrow red bounce at the iris.
  float sheen = spot(r-1.98,.41) * (.026 + .075*right);
  vec3 c = vec3(.008,.009,.012) + ice*sheen*(.85+.1*panel+.05*grain);
  c += red*(.074*spot(r-1.72,.12)+.012*spot(r-1.98,.34));
  c *= 1.-.19*max(grid(t*14.+.1*sin(r*33.),.012),grid(r*15.,.026));
  c *= shadow;
  c *= smoothstep(1.45,3.15,wake);
  if(r<1.71){
    c = vec3(.011,.005,.024) + red*.22*spot(r-1.45,.14);
    c += ice*spot(r-1.29,.19)*right*.32;
    c += red*(.54*spot(r-1.57,.01)+.24*spot(r-1.64,.006));
    c += mix(red,ice,right)*grid(t*94.,.13)*spot(r-1.598,.018)*.51;
    c += red*.11*grid(r*41.,.035)*smoothstep(1.31,1.56,r);
    float glint = spot(t-.49,.22);
    c += ice*right*spot(r-1.48,.044)*(.57+.35*panel+grain*.31);
    c += ice*glint*(spot(r-1.42,.017)+spot(r-1.39,.009)+.5*spot(r-1.45,.064))
        * (.55+.5*grain) * (1.-grid(17.*t,.026));
    c *= smoothstep(1.95,4.1,wake);
    float core = smoothstep(2.12,3.12,wake);
    c += core*red*exp(-r*5.)*.77;
    c += core*vec3(.85,.22,.21)*exp(-abs(p.y)*162.-abs(p.x)*3.8);
  }
  gl_FragColor = vec4(c*(1.-smoothstep(.28,.55,journey)),1.);
}
`;

export const fiber = common + /* glsl */ `
varying float age;
uniform float pixels;
void main(){
  vec3 tint = mix(energy(data.x),vec3(.89,.83,1.),.29);
  vec3 light = tint*data.y;
  if (age > -.07 && age < .23) {
    float spark = spot(age,.024);
    float tail = spot(age-.045,.067);
    light += (mix(tint,vec3(1.),.56)*spark*2.6 + tint*tail*1.2) * sqrt(data.y);
  }
  gl_FragColor=vec4(light*clamp(pixels/205.,.29,1.),1.);
}
`;

export const synapse = common + /* glsl */ `
varying float age;
uniform float activityTime;
void main(){
  vec2 p = gl_PointCoord*2.-1.;
  float r = length(p);
  vec3 tint = energy(data.x);
  float hot = 1.-smoothstep(.06,.145,r);
  float halo = exp(-5.6*r)+.39*spot(r-.16,.018);
  vec3 c = tint*halo+vec3(1.,.9,.87)*hot;
  if (data.z > 1.) {
    c *= 1. + .095*sin(activityTime*2.7);
  } else if (age >= 0. && age < .55) {
    float charge = smoothstep(0.,.055,age) * (1.-smoothstep(.055,.55,age));
    c += charge*(tint*.64*exp(-3.4*r) + vec3(.52,.45,.48)*spot(r,.21));
  }
  gl_FragColor=vec4(data.y*c*(1.-smoothstep(.75,1.,r)),1.);
}
`;
