import React, {useLayoutEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {useCurrentFrame} from 'remotion';
import {FPS} from './lib';
import {
  SINE_K, SINE_W, camAt, clamp01, heightAt, mix, poseAt, setupCam, shotAt, waveAt, dzAt, Pose, WaveP, ws, ease,
} from './world';

/* ---------------- shaders ---------------- */
const WAVE_GLSL = /* glsl */ `
uniform float uT, uA, uZc, uS, uL, uPeel, uChop, uSineA, uSK, uSW;
float hgt(float x, float z){
  float u = z - uZc - uPeel*x;
  float wf = uL*(1.0-0.6*uS);
  float wid = u < 0.0 ? uL*1.35 : wf;
  float g = exp(-(u/wid)*(u/wid));
  float y = uA*g*(1.0+0.1*sin(x*0.25+uT*0.3));
  y += 0.18*sin(0.33*z-1.0*uT) + 0.1*sin(0.21*x+0.27*z-0.7*uT);
  y += uSineA*cos(uSK*z-uSW*uT);
  y += uChop*(0.07*sin(0.9*x+1.3*z-1.6*uT)+0.05*sin(-1.4*x+0.7*z-2.1*uT+1.0)+0.035*sin(2.3*x+2.9*z-3.1*uT));
  return y;
}
float dzf(float x, float z){
  float u = z - uZc - uPeel*x;
  float wf = uL*(1.0-0.6*uS);
  float q = (u+0.35*wf)/(0.8*wf+0.4);
  return uS*uS*uA*0.4*exp(-q*q);
}
vec3 disp(float x, float z){ return vec3(x, hgt(x,z), z + dzf(x,z)); }
`;

const oceanVS = /* glsl */ `
${WAVE_GLSL}
varying vec3 vW; varying vec3 vN; varying float vH; varying float vSteep;
void main(){
  vec3 p0 = position; // plane in xz
  float x = p0.x, z = p0.z;
  vec3 P = disp(x,z);
  float e = 0.08;
  vec3 Px = disp(x+e,z), Pz = disp(x,z+e);
  vec3 N = normalize(cross(Pz-P, Px-P));
  vW = P; vN = N; vH = P.y; vSteep = 1.0 - N.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(P,1.0);
}`;

const oceanFS = /* glsl */ `
uniform float uOpacity, uPulseZ, uPulseOn, uGrid, uA, uFogNear, uFogFar, uT, uClip;
varying vec3 vW; varying vec3 vN; varying float vH; varying float vSteep;
void main(){
  if (abs(vW.x) > uClip) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if (dot(N,V) < 0.0) N = -N;
  vec3 L = normalize(vec3(0.35, 0.8, 0.45));
  float hN = clamp((vH + 0.4)/(max(uA,0.6)+0.6), 0.0, 1.0);
  vec3 deep = vec3(0.016,0.06,0.13);
  vec3 mid = vec3(0.05,0.2,0.45);
  vec3 col = mix(deep, mid, hN);
  float dif = max(dot(N,L),0.0);
  col *= 0.35 + 0.75*dif;
  // subsurface on thin steep face
  col += vec3(0.05,0.35,0.55)*smoothstep(0.25,0.8,vSteep)*hN*0.55;
  float fr = pow(1.0 - max(dot(N,V),0.0), 3.0);
  col += vec3(0.24,0.51,0.96)*fr*0.75;
  vec3 H = normalize(L+V);
  col += vec3(0.85,0.92,1.0)*pow(max(dot(N,H),0.0), 90.0)*0.9;
  // foam on crest
  float foam = smoothstep(0.72, 0.98, hN) * smoothstep(0.2, 0.6, vSteep + 0.25);
  float fn = 0.5+0.5*sin(vW.x*7.0+uT*2.0)*sin(vW.z*9.0-uT*1.3);
  col = mix(col, vec3(0.86,0.93,1.0), foam*(0.45+0.4*fn));
  // tech grid
  vec2 g = abs(fract(vW.xz/1.5)-0.5);
  float line = 1.0 - smoothstep(0.0, 0.035, min(g.x,g.y));
  col += vec3(0.23,0.51,0.96)*line*0.11*uGrid;
  // energy pulse
  float pz = exp(-pow((vW.z - uPulseZ)/1.1, 2.0))*uPulseOn;
  col += vec3(0.38,0.65,1.0)*pz*1.4 + vec3(0.85,0.3,0.6)*pz*0.12;
  float dist = length(cameraPosition - vW);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, vec3(0.045,0.075,0.12), fog);
  float a = uOpacity + pz*0.3;
  gl_FragColor = vec4(col, clamp(a,0.0,1.0)*(1.0-fog*0.0));
}`;

const bedFS = /* glsl */ `
uniform float uOn, uFogNear, uFogFar, uClip;
varying vec3 vW;
void main(){
  if (abs(vW.x) > uClip) discard;
  vec2 g = abs(fract(vW.xz/1.0)-0.5);
  float line = 1.0 - smoothstep(0.0, 0.04, min(g.x,g.y));
  float shallow = smoothstep(-4.5, -1.0, vW.y);
  vec3 col = mix(vec3(0.05,0.06,0.08), vec3(0.11,0.12,0.09), shallow);
  col += mix(vec3(0.2,0.45,0.95), vec3(0.95,0.75,0.3), shallow)*line*0.6;
  float fog = smoothstep(uFogNear, uFogFar, length(cameraPosition - vW));
  col = mix(col, vec3(0.045,0.075,0.12), fog);
  gl_FragColor = vec4(col, uOn);
}`;
const bedVS = /* glsl */ `
varying vec3 vW;
void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;

/* ---------------- Ocean ---------------- */
const setWaveUniforms = (u: any, w: WaveP, t: number) => {
  u.uT.value = t; u.uA.value = w.A; u.uZc.value = w.zc; u.uS.value = w.S; u.uL.value = w.L; u.uPeel.value = w.peel;
  u.uChop.value = w.chop; u.uSineA.value = w.sineA; u.uSK.value = SINE_K; u.uSW.value = SINE_W;
};
const mkU = () => ({
  uT: {value: 0}, uA: {value: 1}, uZc: {value: 0}, uS: {value: 0}, uL: {value: 3}, uPeel: {value: 0}, uChop: {value: 1},
  uSineA: {value: 0}, uSK: {value: SINE_K}, uSW: {value: SINE_W}, uOpacity: {value: 1}, uPulseZ: {value: -99}, uPulseOn: {value: 0},
  uGrid: {value: 1}, uFogNear: {value: 12}, uFogFar: {value: 30}, uClip: {value: 99},
});

const Ocean: React.FC<{t: number; w: WaveP; fd: number}> = ({t, w, fd}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(64, 64, 230, 230);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const mat = useMemo(() => new THREE.ShaderMaterial({vertexShader: oceanVS, fragmentShader: oceanFS, uniforms: mkU(), transparent: true, side: THREE.DoubleSide}), []);
  const u = mat.uniforms as any;
  setWaveUniforms(u, w, t);
  u.uOpacity.value = w.opacity; u.uPulseZ.value = w.pulseZ; u.uPulseOn.value = w.pulseOn; u.uGrid.value = w.grid; u.uClip.value = w.clip; u.uFogNear.value = fd * 1.1 + 2; u.uFogFar.value = fd * 2.6 + 8;
  mat.depthWrite = w.opacity > 0.9;
  return <mesh geometry={geo} material={mat} renderOrder={2} />;
};

const Seabed: React.FC<{on: number; clip: number}> = ({on, clip}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(40, 40, 40, 40);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      p.setY(i, -5.2 + 4.6 * clamp01((z + 10) / 22) + 0.15 * Math.sin(p.getX(i) * 0.6));
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const mat = useMemo(() => new THREE.ShaderMaterial({vertexShader: bedVS, fragmentShader: bedFS, uniforms: {uOn: {value: 1}, uFogNear: {value: 14}, uFogFar: {value: 40}, uClip: {value: 99}}, transparent: true}), []);
  (mat.uniforms as any).uOn.value = on; (mat.uniforms as any).uClip.value = clip;
  if (on <= 0.001) return null;
  return <mesh geometry={geo} material={mat} renderOrder={1} />;
};

/* ---------------- Cross-section curtain ---------------- */
const CNZ = 260;
const curtVS = /* glsl */ `attribute float aV; varying float vV; varying vec3 vW;
void main(){ vV = aV; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
const curtFS = /* glsl */ `uniform float uAlpha, uPulseZ, uPulseOn; varying float vV; varying vec3 vW;
void main(){
  float d = clamp(vV, 0.0, 1.0);
  vec3 col = mix(vec3(0.06,0.22,0.5), vec3(0.01,0.04,0.1), d);
  float edge = 1.0 - smoothstep(0.0, 0.012, d);
  col += vec3(0.45,0.7,1.0)*edge*1.2;
  float pz = exp(-pow((vW.z - uPulseZ)/1.1, 2.0))*uPulseOn;
  col += vec3(0.38,0.65,1.0)*pz*(1.0-0.6*d)*2.0 + vec3(0.85,0.3,0.6)*pz*0.25*(1.0-d);
  // depth contour lines
  float ln = 1.0 - smoothstep(0.0, 0.03, abs(fract(vW.y/1.0)-0.5)*2.0 - 0.94);
  col += vec3(0.23,0.51,0.96)*0.0*ln;
  float fade = 1.0 - smoothstep(14.0, 24.0, abs(vW.z));
  gl_FragColor = vec4(col, (uAlpha*(1.0-0.75*d) + edge*0.6)*fade);
}`;
const Curtain: React.FC<{t: number; w: WaveP}> = ({t, w}) => {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CNZ * 2 * 3), 3));
    const v = new Float32Array(CNZ * 2);
    for (let i = 0; i < CNZ; i++) { v[i * 2] = 0; v[i * 2 + 1] = 1; }
    g.setAttribute('aV', new THREE.BufferAttribute(v, 1));
    const idx: number[] = [];
    for (let i = 0; i < CNZ - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    return g;
  }, []);
  const mat = useMemo(() => new THREE.ShaderMaterial({vertexShader: curtVS, fragmentShader: curtFS, uniforms: {uAlpha: {value: 0.7}, uPulseZ: {value: -99}, uPulseOn: {value: 0}}, transparent: true, depthWrite: false, side: THREE.DoubleSide}), []);
  if (w.clip > 20) return null;
  const x = -w.clip;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < CNZ; i++) {
    const z = -24 + (48 * i) / (CNZ - 1);
    const y = heightAt(w, x, z, t);
    const zz = z + dzAt(w, x, z);
    const bottom = w.seabed > 0 ? -5.2 + 4.6 * clamp01((zz + 10) / 22) + 0.15 * Math.sin(x * 0.6) : -6;
    pos.setXYZ(i * 2, x, y, zz);
    pos.setXYZ(i * 2 + 1, x, bottom, zz);
  }
  pos.needsUpdate = true;
  const u = mat.uniforms as any;
  u.uAlpha.value = w.sineA > 0 ? 0.32 : 0.62; u.uPulseZ.value = w.pulseZ; u.uPulseOn.value = w.pulseOn;
  return <mesh geometry={geo} material={mat} renderOrder={6} />;
};

/* ---------------- Curl (lip) ---------------- */
const CURL_NX = 60, CURL_NP = 28;
const Curl: React.FC<{t: number; w: WaveP}> = ({t, w}) => {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CURL_NX * CURL_NP * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < CURL_NX - 1; i++) for (let j = 0; j < CURL_NP - 1; j++) {
      const a = i * CURL_NP + j, b = (i + 1) * CURL_NP + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    g.setIndex(idx);
    return g;
  }, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({color: '#2f6fc4', emissive: '#0f3a7a', emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide, transparent: true, opacity: 0.92}), []);
  if (w.curl <= 0.001) return null;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < CURL_NX; i++) {
    const xr = Math.min(9, w.clip);
    const x = -xr + (2 * xr * i) / (CURL_NX - 1);
    // find crest along z
    let bz = w.zc, by = -9;
    for (let k = 0; k < 24; k++) {
      const z = w.zc + w.peel * x - 1 + k * 0.1;
      const y = heightAt(w, x, z, t, false);
      if (y > by) { by = y; bz = z; }
    }
    bz += dzAt(w, x, bz);
    const peelK = clamp01(w.curl * 1.25 - (w.clip < 9 ? 0 : Math.max(0, x) * 0.05));
    const R = w.A * 0.42 * (0.6 + 0.4 * peelK);
    const phMax = peelK * Math.PI * 1.2;
    for (let j = 0; j < CURL_NP; j++) {
      const ph = (phMax * j) / (CURL_NP - 1);
      const r = R * (1 - 0.18 * (ph / Math.PI));
      pos.setXYZ(i * CURL_NP + j, x, by - 0.06 + -r * (1 - Math.cos(ph)), bz - 0.15 + r * Math.sin(ph) * 1.1);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return <mesh geometry={geo} material={mat} renderOrder={3} />;
};

/* ---------------- Orbit particle field ---------------- */
const COLS = 17, DEPTHS = 6, ROWS = 3;
const NPART = COLS * DEPTHS * ROWS;
const OrbitField: React.FC<{t: number; on: number}> = ({t, on}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(0.14, 14, 10), []);
  const rgeo = useMemo(() => new THREE.TorusGeometry(1, 0.012, 6, 48), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({color: '#ffffff', emissive: '#3B82F6', emissiveIntensity: 0.8, roughness: 0.3}), []);
  const rmat = useMemo(() => new THREE.MeshBasicMaterial({color: '#60A5FA', transparent: true, opacity: 0.35}), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    const m = ref.current, r = rings.current;
    if (!m || !r) return;
    let n = 0, rn = 0;
    const reveal = ease(t, ws(36) - 0.1, 0.9);
    for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLS; c++) for (let d = 0; d < DEPTHS; d++) {
      const z0 = -8 + c;
      const x0 = (row - 1) * 1.6;
      const y0 = -0.35 - 0.85 * d;
      const a = 0.6 * Math.exp(SINE_K * y0);
      const th = SINE_K * z0 - SINE_W * t;
      const z = z0 - a * Math.sin(th);
      const y = y0 + a * Math.cos(th);
      const stagger = clamp01(reveal * 2.2 - (c / COLS) * 0.8 - d * 0.06);
      const hl = row === 1 && c === 8 && d === 0;
      const s = stagger * (row === 1 ? 1 : 0.75) * (hl ? 1.5 : 1) * on;
      dummy.position.set(x0, y, z);
      dummy.scale.setScalar(Math.max(0.0001, s));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix);
      if (hl) col.set('#FF7A1A'); else col.setHSL(0.6, 0.85, 0.72 - d * 0.08);
      m.setColorAt(n, col);
      n++;
      if (row === 1) {
        dummy.position.set(x0, y0, z0);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.setScalar(Math.max(0.0001, a * stagger * on));
        dummy.updateMatrix();
        r.setMatrixAt(rn++, dummy.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    r.instanceMatrix.needsUpdate = true;
  });
  return (
    <group visible={on > 0.001}>
      <instancedMesh ref={ref} args={[geo, mat, NPART]} renderOrder={4} />
      <instancedMesh ref={rings} args={[rgeo, rmat, COLS * DEPTHS]} renderOrder={4} />
    </group>
  );
};

/* ---------------- Spray ---------------- */
const NSPRAY = 140;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const Spray: React.FC<{t: number; origin: [number, number, number] | null; dir: [number, number, number]; amount: number}> = ({t, origin, dir, amount}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(0.045, 6, 5), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({color: '#dbeafe', transparent: true, opacity: 0.85}), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < NSPRAY; i++) {
      const life = 0.9;
      const age = ((t + hash(i) * life) % life) / life;
      const birth = t - age * life;
      const vx = (hash(i + 3.3) - 0.5) * 1.8 - dir[0] * 1.6;
      const vy = 1.2 + hash(i + 7.1) * 2.2;
      const vz = (hash(i + 9.9) - 0.5) * 1.8 - dir[2] * 1.6;
      const tt = age * life;
      if (!origin || amount <= 0 || birth < 0) { dummy.scale.setScalar(0.0001); }
      else {
        dummy.position.set(origin[0] + vx * tt, origin[1] + vy * tt - 4.9 * tt * tt, origin[2] + vz * tt);
        dummy.scale.setScalar((1 - age) * (0.6 + hash(i + 1.7)) * amount);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, NSPRAY]} renderOrder={5} />;
};

/* ---------------- Ambient motes (floating spray dust) ---------------- */
const NMOTE = 90;
const Motes: React.FC<{t: number; center: [number, number, number]}> = ({t, center}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(0.03, 5, 4), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({color: '#93c5fd', transparent: true, opacity: 0.55}), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < NMOTE; i++) {
      const x = center[0] + (hash(i) - 0.5) * 16 + Math.sin(t * 0.3 + i) * 0.3;
      const y = 0.6 + hash(i + 2) * 4 + Math.sin(t * 0.5 + i * 1.7) * 0.25;
      const z = center[2] + (hash(i + 4) - 0.5) * 16 - t * 0.2;
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.5 + hash(i + 6));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, NMOTE]} />;
};

/* ---------------- Bodysurfer (v3: smooth shading, more segments, sphere head, neck, hands, feet) ---------------- */
const skin = new THREE.MeshStandardMaterial({color: '#E9EDF3', emissive: '#1d3d6b', emissiveIntensity: 0.3, roughness: 0.42, metalness: 0.05});
const suit = new THREE.MeshStandardMaterial({color: '#1F2937', emissive: '#0b1220', roughness: 0.45, metalness: 0.1});
const gearM = new THREE.MeshStandardMaterial({color: '#FF7A1A', emissive: '#7a2c00', emissiveIntensity: 0.6, roughness: 0.35});
const ghostM = new THREE.MeshBasicMaterial({color: '#60A5FA', transparent: true, opacity: 0.35, wireframe: true});
const GEO: Record<string, THREE.BufferGeometry> = {};
const capsule = (r: number, l: number) => (GEO[r + ':' + l] ??= new THREE.CapsuleGeometry(r, l, 10, 20));
const HEAD = new THREE.SphereGeometry(0.135, 32, 24);
const HAND = new THREE.SphereGeometry(0.055, 18, 14);
const FOOT = new THREE.CapsuleGeometry(0.048, 0.14, 8, 16);
const PLANE = new THREE.CapsuleGeometry(0.1, 0.12, 8, 18);

const Limb: React.FC<{pos: [number, number, number]; rot: [number, number, number]; r: number; l: number; mat: THREE.Material; children?: React.ReactNode}> = ({pos, rot, r, l, mat, children}) => (
  <group position={pos} rotation={rot}>
    {/* limb extends along +z from joint; ball joint hides the seam */}
    <mesh material={mat} position={[0, 0, l / 2 + r]} rotation={[Math.PI / 2, 0, 0]} geometry={capsule(r, l)} />
    {children}
  </group>
);

const Surfer: React.FC<{p: Pose}> = ({p}) => {
  if (p.vis <= 0) return null;
  const arm = (reach: number, phase: number, side: number): [number, number, number] => {
    if (phase !== 0) {
      const a = phase + (side > 0 ? 0 : Math.PI);
      return [a, side * 0.12, 0];
    }
    const yaw = mix(Math.PI * 0.95, 0.0, clamp01((reach + 0.3) / 1.3));
    return [0.12 * (1 - reach), side * (yaw + 0.12), 0];
  };
  const kickA = Math.sin(p.kick) * 0.35;
  const foot = (
    <mesh material={skin} geometry={FOOT} position={[0, -0.01, 0.6]} rotation={[Math.PI / 2, 0, 0]} scale={[1.35, 0.6, 1]} />
  );
  const fin = p.fins > 0.001 && (
    <mesh material={gearM} position={[0, -0.01, 0.78]} scale={[p.fins * 0.85, p.fins * 0.18, p.fins * 1.6]} geometry={PLANE} rotation={[Math.PI / 2, 0, 0]} />
  );
  return (
    <group position={p.pos} rotation={[p.pitch, p.yaw, p.roll, 'YXZ']}>
      <group rotation={[p.tumble, 0, 0]}>
        {/* torso along z: chest + hips */}
        <mesh material={suit} rotation={[Math.PI / 2, 0, 0]} geometry={capsule(0.2, 0.5)} position={[0, 0, 0.04]} scale={[1.18, 1, 0.82]} />
        <mesh material={suit} rotation={[Math.PI / 2, 0, 0]} geometry={capsule(0.17, 0.2)} position={[0, -0.01, -0.3]} scale={[1.12, 1, 0.8]} />
        {/* neck + head */}
        <mesh material={skin} rotation={[Math.PI / 2, 0, 0]} geometry={capsule(0.062, 0.1)} position={[0, 0.03, 0.52]} />
        <mesh material={skin} position={[0, 0.07, 0.69]} geometry={HEAD} scale={[0.95, 1, 1.08]} />
        {/* shoulders */}
        <mesh material={skin} position={[0.26, 0.02, 0.36]} geometry={HAND} scale={1.25} />
        <mesh material={skin} position={[-0.26, 0.02, 0.36]} geometry={HAND} scale={1.25} />
        <Limb pos={[0.27, 0.02, 0.36]} rot={arm(p.armR, p.stroke, 1)} r={0.058} l={0.5} mat={skin}>
          <mesh material={skin} geometry={HAND} position={[0, -0.005, 0.68]} scale={[1.15, 0.55, 1.5]} />
          {p.gear > 0.001 && (
            <mesh material={gearM} position={[0, -0.05, 0.7]} scale={[p.gear * 1.1, p.gear * 0.18, p.gear * 1.45]} geometry={PLANE} rotation={[Math.PI / 2, 0, 0]} />
          )}
        </Limb>
        <Limb pos={[-0.27, 0.02, 0.36]} rot={arm(p.armL, p.stroke, -1)} r={0.058} l={0.5} mat={skin}>
          <mesh material={skin} geometry={HAND} position={[0, -0.005, 0.68]} scale={[1.15, 0.55, 1.5]} />
        </Limb>
        {/* legs from hips pointing -z */}
        <Limb pos={[0.12, 0, -0.44]} rot={[kickA + p.knee * 0.3, Math.PI, 0]} r={0.085} l={0.42} mat={suit}>
          <Limb pos={[0, 0, 0.55]} rot={[-p.knee, 0, 0]} r={0.066} l={0.38} mat={skin}>{foot}{fin}</Limb>
        </Limb>
        <Limb pos={[-0.12, 0, -0.44]} rot={[-kickA + p.knee * 0.3, Math.PI, 0]} r={0.085} l={0.42} mat={suit}>
          <Limb pos={[0, 0, 0.55]} rot={[-p.knee, 0, 0]} r={0.066} l={0.38} mat={skin}>{foot}{fin}</Limb>
        </Limb>
        {p.ghost > 0.001 && (
          <mesh material={ghostM} position={[0, -0.22, 0.05]} scale={[1, 1, 1]}>
            <boxGeometry args={[0.6, 0.06, 2.3, 4, 1, 10]} />
          </mesh>
        )}
      </group>
    </group>
  );
};

/* ---------------- backdrop dome (bg layer) ---------------- */
const domeVS = /* glsl */ `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const domeFS = /* glsl */ `varying vec3 vD; uniform float uT;
void main(){
  vec3 d = normalize(vD);
  float y = d.y;
  vec3 hor = vec3(0.045,0.075,0.12);
  vec3 top = vec3(0.03,0.032,0.04);
  vec3 col = mix(hor, top, smoothstep(0.0, 0.5, y));
  col = mix(col, hor*0.8, smoothstep(0.0, -0.35, y));
  col += vec3(0.10,0.2,0.38)*exp(-abs(y-0.01)*22.0)*0.55;
  // faint high-altitude grid for parallax reference
  float az = atan(d.x, d.z);
  float g = 1.0 - smoothstep(0.0, 0.012, abs(fract(az*6.0/3.14159)-0.5)*2.0 - 0.97);
  col += vec3(0.23,0.51,0.96)*0.035*g*smoothstep(0.02,0.25,y)*(1.0-smoothstep(0.3,0.7,y));
  gl_FragColor = vec4(col, 1.0);
}`;
const Dome: React.FC<{c: {pos: [number, number, number]}}> = ({c}) => {
  const geo = useMemo(() => new THREE.SphereGeometry(180, 48, 24), []);
  const mat = useMemo(() => new THREE.ShaderMaterial({vertexShader: domeVS, fragmentShader: domeFS, uniforms: {uT: {value: 0}}, side: THREE.BackSide, depthWrite: false, depthTest: false}), []);
  return <mesh geometry={geo} material={mat} position={c.pos} renderOrder={-10} frustumCulled={false} />;
};

/* ---------------- near-camera droplets (fg layer) ---------------- */
const NDROP = 22;
const Droplets: React.FC<{t: number; c: {pos: [number, number, number]; tgt: [number, number, number]; fov: number}}> = ({t, c}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(1, 12, 10), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({color: '#cfe3ff', transparent: true, opacity: 0.12, depthWrite: false}), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const f = new THREE.Vector3(c.tgt[0] - c.pos[0], c.tgt[1] - c.pos[1], c.tgt[2] - c.pos[2]).normalize();
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    const th = Math.tan(((c.fov / 2) * Math.PI) / 180);
    for (let i = 0; i < NDROP; i++) {
      const z = 1.1 + 2.2 * hash(i + 0.5);
      const fx = ((hash(i + 1.3) + t * 0.012 * (1 + hash(i))) % 1) * 2 - 1;
      const fy = (((hash(i + 2.7) - t * 0.03 * (0.5 + hash(i + 9))) % 1 + 1) % 1) * 2 - 1;
      const x = fx * th * z * (720 / 1280), y = fy * th * z;
      const P = new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]).addScaledVector(f, z).addScaledVector(r, x).addScaledVector(u, y);
      dummy.position.copy(P);
      dummy.scale.setScalar((0.0018 + 0.004 * hash(i + 4.4)) * z);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, NDROP]} renderOrder={20} frustumCulled={false} />;
};

/* ---------------- rig + manual render ---------------- */
const Rig: React.FC<{t: number}> = ({t}) => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    setupCam(camera as THREE.PerspectiveCamera, camAt(t));
    scene.fog = null;
    gl.setClearColor('#0F0F0F', 1);
    gl.render(scene, camera);
  });
  return null;
};

export const Stage3D: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const w = waveAt(t);
  const pose = poseAt(t);
  const sh = shotAt(t);
  const orbitOn = sh.id === 'C0' || sh.id === 'C1' ? 1 : 0;
  // spray source
  let sprayO: [number, number, number] | null = null;
  let sprayAmt = 0;
  let dir: [number, number, number] = [0, 0, 0];
  if (pose.vis > 0 && ['A4', 'A5', 'G4', 'H2', 'I0', 'K0', 'K1', 'K2', 'H0', 'H1', 'F1'].includes(sh.id)) {
    sprayO = [pose.pos[0] - 0.1, pose.pos[1] - 0.05, pose.pos[2]];
    sprayAmt = ['H0', 'H1'].includes(sh.id) ? 0.5 : 1;
    dir = [Math.sin(pose.yaw), 0, Math.cos(pose.yaw)];
  } else if (sh.id === 'F0' || sh.id === 'D2') {
    sprayO = [0, heightAt(w, 0, w.zc, t, false) + 0.1, w.zc + 0.4];
    sprayAmt = 0.8; dir = [0, 0, -0.6];
  }
  const c = camAt(t);
  return (
    <ThreeCanvas width={720} height={1280} frameloop="never" gl={{antialias: true, preserveDrawingBuffer: true}} camera={{fov: 45, near: 0.1, far: 400, position: [0, 3, 10]}} style={{position: 'absolute', left: 0, top: 0}}>
      <ambientLight intensity={0.55} color="#9db4ff" />
      <directionalLight position={[4, 9, 6]} intensity={2.1} color="#ffffff" />
      <directionalLight position={[-6, 2, -8]} intensity={1.2} color="#3B82F6" />
      <pointLight position={[pose.pos[0], pose.pos[1] + 1.5, pose.pos[2] + 1]} intensity={6} distance={6} color="#60A5FA" />
      <pointLight position={[pose.pos[0], pose.pos[1] - 0.6, pose.pos[2]]} intensity={2.5} distance={3} color="#FF8A3D" />
      <directionalLight position={[-3, 1.5, 7]} intensity={0.9} color="#cfe0ff" />
      <Dome c={c} />
      <Seabed on={w.seabed} clip={w.clip} />
      <Curtain t={t} w={w} />
      <Ocean t={t} w={w} fd={Math.hypot(c.pos[0] - c.tgt[0], c.pos[1] - c.tgt[1], c.pos[2] - c.tgt[2])} />
      <Curl t={t} w={w} />
      <OrbitField t={t} on={orbitOn} />
      <Surfer p={pose} />
      <Spray t={t} origin={sprayO} dir={dir} amount={sprayAmt} />
      <Motes t={t} center={[c.tgt[0], 0, c.tgt[2]]} />
      <Droplets t={t} c={c} />
      <Rig t={t} />
    </ThreeCanvas>
  );
};
