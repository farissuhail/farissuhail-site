/**
 * HWU x GAMING: the look and feel of the game world.
 *
 * While the crew game is open this layer swaps the explorer's flat studio look for a
 * working day offshore: a sky with a sun and clouds, a sea with a real swell, light and
 * fog that follow the time of day, rain, worn metal, a handheld in first person, a deck
 * lead who meets you, and marks on the deck that show the way.
 * The explorer itself keeps its clean look: everything here switches off with the game.
 *
 * Illustrative only. Weather, wear and the tools shown are set dressing for a game and
 * say nothing about the condition of any real unit or how work is carried out.
 *
 *   window.mtrSim.time('dawn' | 'gold' | 'storm' | 'dusk')   pick the time of day
 *   window.mtrSim.outfit({ coverall })                       sleeve colour of the hand
 *   window.mtrSim.guide({ x, y, z }, seconds)                marks on the deck to a spot
 *   window.mtrSim.greet() / dismiss()                        the deck lead who meets you
 *   window.mtrSim.state                                      for tests
 */

const PRESETS = {
  dawn: {
    label: '06:40 · CLEAR MORNING', az: 2.35, el: 0.3,
    sun: '#ffe2bd', sunI: 3.4, amb: ['#e4ecf5', '#7c8688', 1.7], fill: ['#cfe0f5', 0.7],
    top: '#2f6fc4', mid: '#86bbe8', hor: '#f6dcc4', fog: '#cddde6', fogD: 0.0011,
    cloud: 0.42, cloudCol: '#fff4e6', swell: 0.55, deep: '#08384d', shallow: '#2c7d92',
    exposure: 1.1, env: 0.4, wet: 0, rain: 0,
  },
  gold: {
    label: '17:40 · GOLDEN HOUR', az: -0.55, el: 0.17,
    sun: '#ffb163', sunI: 3.9, amb: ['#ffd9b8', '#5e5a66', 1.45], fill: ['#9fb4ff', 0.7],
    top: '#345a9c', mid: '#d99a78', hor: '#ffcf8e', fog: '#e2b592', fogD: 0.0015,
    cloud: 0.5, cloudCol: '#ffd2a0', swell: 0.75, deep: '#0a2f44', shallow: '#356f80',
    exposure: 1.08, env: 0.6, wet: 0, rain: 0,
  },
  storm: {
    label: '14:20 · RAIN SQUALL', az: 1.2, el: 0.95,
    sun: '#cfd8de', sunI: 1.15, amb: ['#c3ccd2', '#59626a', 2.5], fill: ['#b9c4cc', 0.6],
    top: '#3d464e', mid: '#69737b', hor: '#939da3', fog: '#88949b', fogD: 0.0058,
    cloud: 1, cloudCol: '#aeb7bd', swell: 1.55, deep: '#12303a', shallow: '#3d5d63',
    exposure: 1.0, env: 0.5, wet: 1, rain: 1,
  },
  dusk: {
    label: '19:05 · DUSK', az: -0.9, el: 0.075,
    sun: '#ff8a4c', sunI: 3.1, amb: ['#8b7cf2', '#5a2c40', 1.55], fill: ['#ff5fa0', 0.9],
    top: '#1a1150', mid: '#74307f', hor: '#ffa353', fog: '#a9607c', fogD: 0.0015,
    cloud: 0.55, cloudCol: '#ff9a7a', swell: 0.65, deep: '#140f3a', shallow: '#5a2f6a',
    exposure: 1.12, env: 0.55, wet: 0, rain: 0,
  },
};

const NOISE = `
float simHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float simNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(simHash(i),simHash(i+vec3(1,0,0)),f.x),mix(simHash(i+vec3(0,1,0)),simHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(simHash(i+vec3(0,0,1)),simHash(i+vec3(1,0,1)),f.x),mix(simHash(i+vec3(0,1,1)),simHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float simFbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*simNoise(p);p=p*2.03+7.1;a*=.5;}return s;}
`;

// One sky, shared by the dome you see and the small copy the reflections are baked from.
const SKY_FRAG = `
uniform vec3 uTop,uMid,uHor,uSunDir,uSunCol,uCloudCol;uniform float uCloud,uTime;varying vec3 vDir;
${NOISE}
void main(){
  vec3 d=normalize(vDir);float h=d.y;
  vec3 c=mix(uHor,uMid,smoothstep(-.02,.2,h));c=mix(c,uTop,smoothstep(.12,.75,h));
  float s=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(s,6.)*.18+pow(s,48.)*.4)*(1.-uCloud*.75);
  c+=uSunCol*smoothstep(.9992,.9997,s)*4.*(1.-uCloud);
  if(h>-.01){
    vec2 q=d.xz/(h+.14);
    float n=simFbm(vec3(q*.75+uTime*.006,uTime*.004));
    float cover=smoothstep(1.-uCloud*.95,1.25-uCloud*.75,n+.28)*smoothstep(-.01,.14,h);
    vec3 lit=mix(uCloudCol*.5,uCloudCol,smoothstep(.35,.9,n))+uSunCol*pow(s,5.)*.3;
    c=mix(c,lit,cover*.9);
  }
  c=mix(c,uHor,smoothstep(.0,-.12,h));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SKY_VERT = `varying vec3 vDir;void main(){vDir=position;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_Position.z=gl_Position.w;}`;

const SEA_VERT = `
uniform float uTime,uSwell;varying vec3 vWorld;varying float vCrest;
vec3 wave(vec2 dir,float len,float amp,float speed,vec2 p,inout float crest){
  float k=6.2831853/len,f=k*dot(dir,p)-speed*uTime,a=amp*uSwell;
  crest+=sin(f)*a;
  return vec3(dir.x*a*cos(f)*.75,a*sin(f),dir.y*a*cos(f)*.75);
}
void main(){
  vec3 w=(modelMatrix*vec4(position,1.)).xyz;float crest=0.;
  float fade=1.-smoothstep(650.,1150.,length(w.xz));
  vec3 o=vec3(0.);
  o+=wave(normalize(vec2(1.,.35)),74.,.95,.85,w.xz,crest);
  o+=wave(normalize(vec2(.6,1.)),41.,.5,1.05,w.xz,crest);
  o+=wave(normalize(vec2(-.35,1.)),23.,.26,1.4,w.xz,crest);
  o+=wave(normalize(vec2(1.,-.7)),12.,.13,1.9,w.xz,crest);
  w+=o*fade;vCrest=crest*fade;vWorld=w;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}`;
const SEA_FRAG = `
uniform float uTime,uSwell,uFogD,uWet;uniform vec3 uEye,uSunDir,uSunCol,uTop,uMid,uHor,uDeep,uShallow,uFog;
varying vec3 vWorld;varying float vCrest;
${NOISE}
float h(vec2 p){
  float t=uTime;
  float v=sin(dot(p,normalize(vec2(1.,.35)))*.0849-.85*t)*.95+sin(dot(p,normalize(vec2(.6,1.)))*.1532-1.05*t)*.5
         +sin(dot(p,normalize(vec2(-.35,1.)))*.2732-1.4*t)*.26+sin(dot(p,normalize(vec2(1.,-.7)))*.5236-1.9*t)*.13;
  v*=uSwell;
  v+=(simNoise(vec3(p*.55+vec2(t*.5,t*.3),t*.25))-.5)*.34*(.6+uSwell*.4);
  v+=(simNoise(vec3(p*1.9-vec2(t*.7,t*.2),t*.4))-.5)*.12;
  return v;
}
void main(){
  vec3 v=uEye-vWorld;float dist=length(v);v/=dist;
  float e=mix(.35,2.2,smoothstep(20.,500.,dist));
  float h0=h(vWorld.xz);
  vec3 n=normalize(vec3(h0-h(vWorld.xz+vec2(e,0.)),e,h0-h(vWorld.xz+vec2(0.,e))));
  n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(300.,1100.,dist)*.8));
  float fres=.03+.97*pow(1.-max(dot(v,n),0.),5.);
  vec3 r=reflect(-v,n);r.y=abs(r.y);
  vec3 sky=mix(uHor,uMid,smoothstep(0.,.25,r.y));sky=mix(sky,uTop,smoothstep(.2,.8,r.y));
  vec3 body=mix(uDeep,uShallow,clamp(.32+h0*.3+max(dot(n,uSunDir),0.)*.25,0.,1.));
  vec3 c=mix(body,sky,fres);
  float spec=pow(max(dot(r,uSunDir),0.),220.)*2.6+pow(max(dot(r,uSunDir),0.),28.)*.22;
  c+=uSunCol*spec*(1.-uWet*.8);
  float foam=smoothstep(.62*uSwell+.35,1.05*uSwell+.7,vCrest+h0*.35)*smoothstep(.35,.75,simNoise(vec3(vWorld.xz*.9,uTime*.4)));
  foam+=smoothstep(.78,.95,simNoise(vec3(vWorld.xz*.23+uTime*.05,uTime*.08)))*.12*uSwell;
  c=mix(c,vec3(.93,.96,.97)*(.55+.45*max(uSunDir.y,.25)),clamp(foam,0.,1.)*.8*(1.-smoothstep(200.,700.,dist)));
  c=mix(c,mix(uFog,uHor,smoothstep(350.,1150.,dist)),1.-exp(-dist*dist*uFogD*uFogD));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RAIN_VERT = `
uniform float uTime;uniform vec3 uEye;attribute float aEnd;varying float vA;
void main(){
  vec3 box=vec3(46.,34.,46.);
  vec3 p=position;p.y-=uTime*(26.+fract(position.x*7.3)*10.);p.x+=uTime*5.;
  p=mod(p,box)-box*.5+vec3(uEye.x,uEye.y+6.,uEye.z);
  p.y+=aEnd*.85;p.x-=aEnd*.16;
  vA=aEnd;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const RAIN_FRAG = `varying float vA;void main(){gl_FragColor=vec4(.82,.88,.92,.2+.22*vA);}`;

/* ------------------------------------------------------------ worn metal */

// Shared by every patched material, so one number turns the wear on and off.
const WEAR = { uSimWear: { value: 0 }, uSimWet: { value: 0 } };
function patchMaterial(mat) {
  if (!mat?.isMeshStandardMaterial || mat.userData.simWear) return;
  mat.userData.simWear = true;
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    before?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, WEAR);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSimW;varying vec3 vSimN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 sw = vec4(transformed, 1.0); vec3 sn = objectNormal;
      #ifdef USE_INSTANCING
        sw = instanceMatrix * sw; sn = mat3(instanceMatrix) * sn;
      #endif
        vSimW = (modelMatrix * sw).xyz; vSimN = normalize(mat3(modelMatrix) * sn); }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSimWear;uniform float uSimWet;varying vec3 vSimW;varying vec3 vSimN;float simRough=0.;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uSimWear > 0.0) {
        vec3 sp = vSimW; vec3 sn = normalize(vSimN);
        float up = clamp(sn.y, 0., 1.), side = 1. - abs(sn.y), near = 1. - smoothstep(10., 34., length(vViewPosition));
        float big = simNoise(sp * .33), mid = simNoise(sp * 1.6 + 11.), fine = simNoise(sp * 8.5 + 3.);
        float grime = smoothstep(.38, .82, big * .6 + mid * .4);
        float streak = side * smoothstep(.5, .92, simNoise(vec3(sp.x * 3.3, sp.y * .2, sp.z * 3.3)));
        float rust = smoothstep(.6, .88, mid * .5 + fine * .22 + big * .32) * (.35 + side * .65);
        float sat = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) - min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        vec3 c = diffuseColor.rgb;
        c = mix(c, c * vec3(.6, .59, .57), grime * .5 * uSimWear);
        c = mix(c, vec3(.34, .16, .075) * (.7 + fine * .6), rust * .4 * uSimWear * (1. - sat * .35));
        c = mix(c, c * .7, streak * .45 * uSimWear);
        c *= 1. + (fine - .5) * .16 * uSimWear * near;
        // Raised tread on anything you can stand on, seen only up close.
        vec2 q = sp.xz * 9.; vec2 cell = fract(q) - .5; float flip = mod(floor(q.x) + floor(q.y), 2.);
        vec2 dq = flip > .5 ? cell : cell.yx;
        float lug = 1. - smoothstep(.07, .13, abs(dq.x)) * 1.; lug *= 1. - smoothstep(.3, .38, abs(dq.y));
        c *= 1. + (lug - .25) * .2 * smoothstep(.8, .97, up) * near * uSimWear;
        c = mix(c, c * .62, uSimWet * (.35 + up * .4));
        diffuseColor.rgb = c;
        simRough = (rust * .28 + grime * .12 - lug * .1 * up) * uSimWear - uSimWet * (.3 + up * .32);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + simRough, .05, 1.);');
  };
  mat.customProgramCacheKey = () => 'sim-wear';
  mat.needsUpdate = true;
}

/* ----------------------------------------------------------------- state */

let kit = null;     // the scene's walk kit
let S = null;       // everything built for the current scene
let on = false, preset = 'dusk', raf = 0, sleeve = '#12305a';

const game = () => window.mtrGame;
const walk = () => window.mtrWalk;

function build() {
  const { THREE, scene, camera, renderer } = kit;
  const col = (v) => new THREE.Color(v);
  const u = {
    uTime: { value: 0 }, uEye: { value: camera.position },
    uTop: { value: col('#000') }, uMid: { value: col('#000') }, uHor: { value: col('#000') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: col('#fff') }, uCloudCol: { value: col('#fff') }, uCloud: { value: 0 },
    uSwell: { value: 1 }, uDeep: { value: col('#000') }, uShallow: { value: col('#000') }, uFog: { value: col('#000') }, uFogD: { value: 0.001 }, uWet: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyMat);
  sky.name = 'Game sky'; sky.renderOrder = -20; sky.frustumCulled = false; sky.scale.setScalar(1800);
  sky.onBeforeRender = (_r, _s, cam) => { sky.position.copy(cam.position); sky.updateMatrixWorld(); };

  const seaGeo = new THREE.PlaneGeometry(2600, 2600, 260, 260); seaGeo.rotateX(-Math.PI / 2);
  // Finer in the middle, where the unit stands, than out at the horizon.
  const sp = seaGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) / 1300, z = sp.getZ(i) / 1300; sp.setX(i, Math.sign(x) * Math.pow(Math.abs(x), 1.6) * 1300); sp.setZ(i, Math.sign(z) * Math.pow(Math.abs(z), 1.6) * 1300); }
  const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, fog: false }));
  sea.name = 'Game sea'; sea.frustumCulled = false; sea.renderOrder = 1;

  const N = 1400, rp = new Float32Array(N * 6), re = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const x = Math.random() * 46, y = Math.random() * 34, z = Math.random() * 46; rp.set([x, y, z, x, y, z], i * 6); re[i * 2 + 1] = 1; }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(re, 1));
  const rain = new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, fog: false }));
  rain.name = 'Game rain'; rain.frustumCulled = false; rain.renderOrder = 6;

  // The scene's own sea and lights, kept so they can be put back.
  let water = null; const lights = [];
  scene.traverse((o) => { if (o.isMesh && o.material?.uniforms?.uOpacity) water = o; if (o.isLight) lights.push(o); });
  const sun = lights.find((l) => l.isDirectionalLight && l.castShadow), fill = lights.find((l) => l.isDirectionalLight && !l.castShadow), amb = lights.find((l) => l.isHemisphereLight);
  const keep = {
    bg: scene.background?.clone?.(), fog: scene.fog && { color: scene.fog.color.clone(), density: scene.fog.density },
    exposure: renderer.toneMappingExposure, env: scene.environment, envI: scene.environmentIntensity,
    sun: sun && { p: sun.position.clone(), c: sun.color.clone(), i: sun.intensity },
    fill: fill && { c: fill.color.clone(), i: fill.intensity },
    amb: amb && { c: amb.color.clone(), g: amb.groundColor.clone(), i: amb.intensity },
  };

  // Reflections come from a small copy of the sky.
  const envScene = new THREE.Scene(), envSky = new THREE.Mesh(sky.geometry, skyMat);
  envSky.scale.setScalar(50); envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);

  for (const o of kit.renderables) for (const m of Array.isArray(o.material) ? o.material : [o.material]) patchMaterial(m);

  S = { THREE, u, sky, sea, rain, water, sun, fill, amb, keep, envScene, pmrem, envTarget: null, hand: buildHand(THREE), t0: performance.now(), last: performance.now(), work: 0, ready: 0, bob: 0, px: 0, pz: 0, held: 0, plan: null, trail: null, mate: null, mateAt: null };
}

/* ------------------------------------------------ the hand and its checker */

// What you carry on a job: a rugged handheld for the checks. Its screen shows the check
// running while E is held. A stand-in for whatever a site really issues.
function buildHand(THREE) {
  const g = new THREE.Group(); g.name = 'First-person handheld';
  const std = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const sleeveMat = std(sleeve, 0.85), glove = std('#262d31', 0.9), cuff = std('#11181b', 0.8);
  const shell = std('#182024', 0.55, 0.2), guard = std('#f4a03a', 0.6, 0.05), key = std('#46545a', 0.5, 0.3);
  const add = (geo, mat, p, r, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (r) m.rotation.set(...r); if (s) m.scale.set(...s); m.castShadow = false; m.frustumCulled = false; g.add(m); return m; };
  // Body, corner guards, screen, keys and a sensor nub. The screen faces you (+z).
  add(new THREE.BoxGeometry(0.08, 0.148, 0.022), shell, [0, 0, 0]);
  for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) add(new THREE.BoxGeometry(0.022, 0.03, 0.028), guard, [x * 0.032, y * 0.062, 0]);
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 192;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.PlaneGeometry(0.062, 0.093), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }), [0, 0.014, 0.0116]);
  for (let i = -1; i <= 1; i++) add(new THREE.BoxGeometry(0.014, 0.008, 0.004), key, [i * 0.02, -0.05, 0.0115]);
  add(new THREE.CylinderGeometry(0.007, 0.007, 0.026, 10), shell, [0.024, 0.086, 0]);
  // A gloved right hand: palm behind the lower half, thumb over the front edge, fingertips round the far side.
  add(new THREE.SphereGeometry(0.046, 16, 12), glove, [0.01, -0.045, -0.03], null, [1, 1.05, 0.5]);
  add(new THREE.CapsuleGeometry(0.012, 0.04, 4, 10), glove, [0.037, -0.042, 0.016], [0, 0, 0.55]);
  for (let i = 0; i < 4; i++) add(new THREE.CapsuleGeometry(0.0105, 0.018, 4, 10), glove, [-0.043, -i * 0.021, -0.004], [Math.PI / 2, 0, 0]);
  // Cuff and forearm, running back and down to the lower right corner.
  const along = new THREE.Vector3(0.3, -0.52, 0.8).normalize(), up = new THREE.Vector3(0, 1, 0), wrist = new THREE.Vector3(0.028, -0.085, -0.03);
  const arm = (geo, mat, at) => { const m = add(geo, mat, [0, 0, 0]); m.position.copy(wrist).addScaledVector(along, at); m.quaternion.setFromUnitVectors(up, along); };
  arm(new THREE.CylinderGeometry(0.04, 0.037, 0.04, 16), cuff, 0.02);
  arm(new THREE.CylinderGeometry(0.052, 0.038, 0.38, 16), sleeveMat, 0.22);
  g.scale.setScalar(0.82);
  g.visible = false;
  g.userData = { sleeveMat, canvas, tex, shown: '' };
  drawScreen(g, 'READY', 0);
  return g;
}

/** The handheld's screen: a ring that fills as a check runs, and one word under it. */
function drawScreen(hand, label, p) {
  const d = hand.userData, sig = label + ':' + Math.round(p * 50);
  if (d.shown === sig) return;
  d.shown = sig;
  const c = d.canvas.getContext('2d'), done = p >= 1;
  c.fillStyle = '#06181e'; c.fillRect(0, 0, 128, 192);
  c.fillStyle = '#0f2f36'; c.fillRect(0, 0, 128, 26);
  c.fillStyle = '#38d6a0'; c.fillRect(9, 9, 20, 8);
  c.fillStyle = '#5f858b'; c.fillRect(36, 11, 44, 4); c.fillRect(100, 9, 19, 8);
  c.lineWidth = 11; c.lineCap = 'round';
  c.strokeStyle = '#17424a'; c.beginPath(); c.arc(64, 92, 39, 0, Math.PI * 2); c.stroke();
  if (p > 0) { c.strokeStyle = done ? '#38d6a0' : '#f4a03a'; c.beginPath(); c.arc(64, 92, 39, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p)); c.stroke(); }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#eaf6f7'; c.font = '700 25px Poppins, Arial, sans-serif';
  if (p > 0) c.fillText(Math.round(Math.min(1, p) * 100) + '%', 64, 94);
  else { c.fillStyle = '#38d6a0'; c.beginPath(); c.arc(64, 92, 7, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = p > 0 ? '#f4a03a' : '#9fd9c9'; c.font = '700 14px Poppins, Arial, sans-serif';
  c.fillText(label, 64, 162);
  d.tex.needsUpdate = true;
}

/* -------------------------------------------------------------- applying */

function apply(name = preset) {
  if (!S) return;
  const p = PRESETS[name] || PRESETS.dusk; preset = PRESETS[name] ? name : 'dusk';
  const { u, THREE } = S, { scene, renderer } = kit;
  const dir = new THREE.Vector3(Math.cos(p.el) * Math.sin(p.az), Math.sin(p.el), Math.cos(p.el) * Math.cos(p.az));
  u.uTop.value.set(p.top); u.uMid.value.set(p.mid); u.uHor.value.set(p.hor);
  u.uSunDir.value.copy(dir); u.uSunCol.value.set(p.sun); u.uCloudCol.value.set(p.cloudCol); u.uCloud.value = p.cloud;
  u.uSwell.value = p.swell; u.uDeep.value.set(p.deep); u.uShallow.value.set(p.shallow); u.uFog.value.set(p.fog); u.uFogD.value = p.fogD; u.uWet.value = p.wet;
  if (S.sun) { S.sun.position.copy(dir).multiplyScalar(230); S.sun.color.set(p.sun); S.sun.intensity = p.sunI; }
  if (S.fill) { S.fill.color.set(p.fill[0]); S.fill.intensity = p.fill[1]; }
  if (S.amb) { S.amb.color.set(p.amb[0]); S.amb.groundColor.set(p.amb[1]); S.amb.intensity = p.amb[2]; }
  if (scene.fog) { scene.fog.color.set(p.fog); scene.fog.density = p.fogD; }
  scene.background?.set?.(p.hor);
  renderer.toneMappingExposure = p.exposure;
  WEAR.uSimWear.value = 1; WEAR.uSimWet.value = p.wet;
  S.rain.visible = !!p.rain;
  S.envTarget?.dispose();
  S.envTarget = S.pmrem.fromScene(S.envScene, 0, 0.1, 200);
  scene.environment = S.envTarget.texture; scene.environmentIntensity = p.env;
  document.body.dataset.simTime = preset;
  dispatchEvent(new CustomEvent('mtr-sim', { detail: { time: preset, label: p.label } }));
}

function enable() {
  if (on || !kit || kit.mode === 'land') return;
  if (!S) build();
  on = true;
  const { scene } = kit;
  scene.add(S.sky, S.sea, S.rain);
  if (!kit.camera.parent) scene.add(kit.camera);   // the hand rides on the camera, so it never trails a quick turn
  kit.camera.add(S.hand);
  if (S.water) S.water.visible = false;
  apply(preset);
  cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
}

function disable() {
  if (!on || !S) { on = false; return; }
  on = false; cancelAnimationFrame(raf);
  const { scene, renderer } = kit, k = S.keep;
  for (const o of [S.sky, S.sea, S.rain]) scene.remove(o);
  clearTrail(); S.mateAt = null; if (S.mate) S.mate.root.visible = false;
  kit.camera.remove(S.hand);
  if (kit.camera.parent === scene) scene.remove(kit.camera);
  if (S.water) S.water.visible = true;
  if (k.bg) scene.background?.copy?.(k.bg);
  if (k.fog && scene.fog) { scene.fog.color.copy(k.fog.color); scene.fog.density = k.fog.density; }
  renderer.toneMappingExposure = k.exposure;
  scene.environment = k.env ?? null; scene.environmentIntensity = k.envI ?? 1;
  S.envTarget?.dispose(); S.envTarget = null;
  if (S.sun && k.sun) { S.sun.position.copy(k.sun.p); S.sun.color.copy(k.sun.c); S.sun.intensity = k.sun.i; }
  if (S.fill && k.fill) { S.fill.color.copy(k.fill.c); S.fill.intensity = k.fill.i; }
  if (S.amb && k.amb) { S.amb.color.copy(k.amb.c); S.amb.groundColor.copy(k.amb.g); S.amb.intensity = k.amb.i; }
  WEAR.uSimWear.value = 0; WEAR.uSimWet.value = 0;
  delete document.body.dataset.simTime;
}

/* ----------------------------------------------------------------- frame */

function frame(now) {
  if (!on || !S) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  S.u.uTime.value = still ? 12 : (now - S.t0) / 1000;

  const { camera } = kit, w = walk()?.state, g = game()?.state, run = g?.run;
  const playing = document.body.classList.contains('nocap-play') && g?.screen === 'play';
  const hand = S.hand, show = !!(playing && w?.firstPerson);
  hand.visible = show;
  const working = !!(show && run && run.kind === 'hold' && run.inReach && run.held > S.held - 1e-6 && run.held > 0.02);
  S.held = run?.held || 0;
  S.work += ((working ? 1 : 0) - S.work) * Math.min(1, dt * 9);
  if (show) {
    const moved = Math.hypot(w.x - S.px, w.z - S.pz); S.px = w.x; S.pz = w.z;
    if (!still) S.bob += Math.min(0.2, moved) * 5.2;
    // The handheld rides low while you walk and comes up when there is a check to run.
    S.ready += ((run?.kind === 'hold' ? 1 : 0) - S.ready) * Math.min(1, dt * 5);
    const t = S.u.uTime.value, k = S.work, up = S.ready;
    hand.position.set(
      0.215 - k * 0.05 + Math.sin(S.bob) * 0.008,
      -0.235 + up * 0.05 + k * 0.03 + Math.abs(Math.cos(S.bob)) * 0.008 + Math.sin(t * 1.3) * 0.003,
      -0.44 + k * 0.03,
    );
    hand.rotation.set(-0.34 + up * 0.1, -0.3 + k * 0.08, 0.07);
    const kind = run?.kind, progress = kind === 'hold' ? Math.min(1, (run.held || 0) / (run.need || 2.2)) : 0;
    drawScreen(hand, working ? 'CHECKING' : kind === 'hold' ? (run.inReach ? 'HOLD E' : 'GO TO POINT') : kind === 'tag' ? 'FIND + TAG' : kind === 'ask' ? 'ON THE WAY' : 'READY', progress);
  }
  trail(dt, w, still);
  mateFrame(dt, w, playing);
}

/* ----------------------------------------------- guide marks on the deck */

// Asked for with N: a line of marks on the deck from where you stand to the job, found by
// trying the same steps walk mode allows, a few milliseconds a frame so nothing stalls.
const GRID = 1;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const TRAIL_VERT = `attribute float aK;varying float vK;
void main(){vK=aK;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`;
const TRAIL_FRAG = `uniform float uTime;uniform float uFade;uniform vec3 uCol;varying float vK;
void main(){float run=fract(vK*.085-uTime*.8);float glow=smoothstep(.62,1.,run);
gl_FragColor=vec4(mix(uCol,vec3(1.),glow*.55)*(1.1+.7*glow),uFade*(.78+.22*glow));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

function guide(to, sec = 15) {
  clearTrail();
  const w = walk(), st = w?.state;
  if (!on || !S || !to || !st || !w.stepTo) return false;
  const start = { ix: 0, iz: 0, x: st.x, y: st.y, z: st.z, g: 0, h: Math.hypot(to.x - st.x, to.z - st.z), prev: null, closed: false };
  start.f = start.h;
  // A job on another deck: the marks lead to the point below or above it, where the level buttons take over.
  S.plan = { to, sec, open: [start], nodes: new Map([['0,0', start]]), best: start, n: 0, goal: false, otherDeck: Math.abs(to.y - st.y) > 1.5 };
  return true;
}

function planStep(budget) {
  const P = S.plan, w = walk();
  if (!w?.state || !w.stepTo) { S.plan = null; return; }
  const t0 = performance.now();
  while (P.open.length && P.n < 1500) {
    if (performance.now() - t0 > budget) return;   // carry on next frame
    let bi = 0;
    for (let i = 1; i < P.open.length; i++) if (P.open[i].f < P.open[bi].f) bi = i;
    const n = P.open.splice(bi, 1)[0]; n.closed = true; P.n++;
    if (n.h < P.best.h) P.best = n;
    if (n.h <= GRID * 0.75 && (P.otherDeck || Math.abs(n.y - P.to.y) <= 1.2)) { P.best = n; P.goal = true; break; }
    for (const [ax, az] of DIRS) {
      const ix = n.ix + ax, iz = n.iz + az, key = ix + ',' + iz;
      let m = P.nodes.get(key);
      if (m?.closed) continue;
      const y = w.stepTo(n.x, n.y, n.z, ax * GRID, az * GRID);
      if (y == null) continue;
      const g = n.g + Math.hypot(ax, az) * GRID;
      if (!m) {
        m = { ix, iz, x: n.x + ax * GRID, y, z: n.z + az * GRID, g, prev: n, closed: false };
        m.h = Math.hypot(P.to.x - m.x, P.to.z - m.z); m.f = g + m.h * 1.25;
        P.nodes.set(key, m); P.open.push(m);
      } else if (g < m.g) { m.g = g; m.y = y; m.prev = n; m.f = g + m.h * 1.25; }
    }
  }
  S.plan = null;
  showTrail(P);
}

function showTrail(P) {
  const { THREE } = S;
  let pts = [];
  for (let n = P.best; n; n = n.prev) pts.push([n.x, n.y, n.z]);
  pts.reverse();
  if (P.goal && !P.otherDeck) pts.push([P.to.x, P.to.y, P.to.z]);
  if (pts.length < 2) return;
  // Round the grid's corners off, then set a mark every 0.7 m along the line.
  for (let pass = 0; pass < 2; pass++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25, a[2] * 0.75 + b[2] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75, a[2] * 0.25 + b[2] * 0.75]);
    }
    out.push(pts[pts.length - 1]); pts = out;
  }
  const marks = []; let carry = 0.9;
  for (let i = 0; i < pts.length - 1 && marks.length < 240; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-4) continue;
    while (carry <= len && marks.length < 240) {
      const t = carry / len;
      marks.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, Math.atan2(b[0] - a[0], b[2] - a[2])]);
      carry += 0.7;
    }
    carry -= len;
  }
  if (!marks.length) return;
  // One chevron, pointing along +z, drawn once per mark.
  const geo = new THREE.BufferGeometry();
  const v = [[0, 0.25], [-0.21, -0.03], [-0.21, -0.17], [0, 0.09], [0.21, -0.17], [0.21, -0.03]].flatMap(([x, z]) => [x, 0, z]);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  geo.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(marks.map((_, i) => i)), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uCol: { value: new THREE.Color('#38d6a0') } },
    vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, marks.length);
  mesh.name = 'Guide marks'; mesh.frustumCulled = false; mesh.renderOrder = 5;
  const o = new THREE.Object3D();
  marks.forEach(([x, y, z, yaw], i) => { o.position.set(x, y + 0.06, z); o.rotation.set(0, yaw, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.instanceMatrix.needsUpdate = true;
  kit.scene.add(mesh);
  S.trail = { mesh, mat, left: P.sec, sec: P.sec, count: marks.length, reached: P.goal };
}

function clearTrail() {
  if (!S) return;
  S.plan = null;
  const T = S.trail; if (!T) return;
  T.mesh.parent?.remove(T.mesh); T.mesh.geometry.dispose(); T.mat.dispose();
  S.trail = null;
}

function trail(dt, w, still) {
  if (S.plan) planStep(5);
  const T = S.trail; if (!T) return;
  T.left -= dt;
  if (T.left <= 0 || !w) { clearTrail(); return; }
  T.mat.uniforms.uFade.value = Math.max(0, Math.min(1, T.left / 1.5, (T.sec - T.left) / 0.35));
  T.mat.uniforms.uTime.value = still ? 0.9 : S.u.uTime.value;
}

/* --------------------------------------------------------- the deck lead */

// A second crew member who meets you at the start of a job. Set dressing: they stand,
// breathe and turn to face you. What they say is the game's (tools/mtr-drilltech-game).
const MATE_LOOK = { coverall: '#0f4c45', vest: '#ff7a1a', hat: '#f4a03a' };

/** Stand the deck lead a few steps from the player; returns the heading that faces them. */
function greet() {
  const w = walk(), st = w?.state;
  if (!on || !S || !st || !w.stepTo || !w.crew) return null;
  let best = null;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, dx = Math.sin(a) * 0.8, dz = Math.cos(a) * 0.8;
    let x = st.x, y = st.y, z = st.z, clear = true;
    for (let s = 0; s < 4 && clear; s++) { const ny = w.stepTo(x, y, z, dx, dz); if (ny == null) clear = false; else { x += dx; z += dz; y = ny; } }
    if (!clear || Math.abs(y - st.y) > 0.3) continue;
    // Room behind them and to either side reads better than a figure pressed against a rail.
    let room = 0;
    for (const [bx, bz] of [[dx, dz], [dz, -dx], [-dz, dx]]) if (w.stepTo(x, y, z, bx, bz) != null) room++;
    if (!best || room > best.room) best = { x, y, z, room, yaw: a };
    if (room === 3) break;
  }
  if (!best) return null;
  S.mateAt = { x: best.x, y: best.y, z: best.z, yaw: best.yaw + Math.PI };
  if (!S.mate && !S.mateLoading) {
    const mine = S; S.mateLoading = true;
    w.crew(MATE_LOOK).then((c) => {
      mine.mateLoading = false;
      if (!c) return;
      if (S !== mine) { c.dispose(); return; }
      c.root.visible = false; kit.scene.add(c.root); S.mate = c;
    });
  }
  return { yaw: best.yaw, x: best.x, y: best.y, z: best.z };
}

function mateFrame(dt, w, playing) {
  const m = S.mate; if (!m) return;
  const at = S.mateAt, show = !!(playing && at);
  m.root.visible = show;
  if (!show) return;
  if (w && Math.hypot(w.x - at.x, w.z - at.z) > 0.7) {
    let d = Math.atan2(w.x - at.x, w.z - at.z) - at.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    at.yaw += d * Math.min(1, dt * 2.5);
  }
  m.root.position.set(at.x, at.y, at.z); m.root.rotation.y = at.yaw;
  m.update(dt, { moveAmt: 0, running: false, grounded: true, speed: 0 });
}

/* ---------------------------------------------------------------- wiring */

function sync() { const want = document.body.classList.contains('nocap-on'); if (want && !on) enable(); else if (!want && on) disable(); }
function bind(api) { unbind(); kit = api?.walkKit || null; sync(); }
function unbind() {
  if (S) {
    disable(); S.pmrem.dispose();
    for (const o of [S.sky, S.sea, S.rain]) { o.geometry.dispose(); o.material.dispose(); }
    S.hand.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    if (S.mate) { S.mate.root.parent?.remove(S.mate.root); S.mate.dispose(); }
  }
  S = null; kit = null; on = false;
}
addEventListener('mtr-scene', (e) => bind(e.detail));
addEventListener('mtr-scene-dispose', unbind);
new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if (window.__mtrScene) bind(window.__mtrScene);

window.mtrSim = {
  time(name) { if (!PRESETS[name]) return false; preset = name; if (on) apply(name); return true; },
  outfit(o) { if (o?.coverall) { sleeve = o.coverall; S?.hand.userData.sleeveMat.color.set(sleeve); } },
  label: (name = preset) => PRESETS[name]?.label || '',
  times: () => Object.keys(PRESETS),
  // Marks on the deck to a spot { x, y, z } for some seconds; guide(null) takes them away.
  guide(to, sec) { if (!to) { clearTrail(); return false; } return guide(to, sec); },
  // The deck lead: greet() stands them near the player and returns the heading that faces them.
  greet, dismiss() { if (S) S.mateAt = null; },
  get state() {
    return {
      on, time: preset, label: PRESETS[preset].label, hand: !!S?.hand.visible, screen: S?.hand.userData.shown || '', work: S ? +S.work.toFixed(2) : 0, rain: !!S?.rain.visible, wear: WEAR.uSimWear.value, sea: !!S?.sea.parent,
      guide: S?.trail ? S.trail.count : 0, planning: !!S?.plan, reached: !!S?.trail?.reached, mate: !!(S?.mate?.root.visible), mateAt: S?.mateAt ? { x: S.mateAt.x, z: S.mateAt.z } : null,
    };
  },
};
