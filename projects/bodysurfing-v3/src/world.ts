// Deterministic world model: everything is a pure function of t (seconds).
import * as THREE from 'three';
import {Easing, interpolate} from 'remotion';
import {W} from './lib';

export const ws = (i: number) => W[i].start;
export const EASE = Easing.bezier(0.16, 1, 0.3, 1);
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (t: number, s: number, d: number) => EASE(clamp01((t - s) / d));
export const lerp3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export type V3 = [number, number, number];

/* ---------------- shots ---------------- */
export type Enter = 'cut' | 'zoom' | 'swoop';
export type ShotId =
  | 'A0' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5'
  | 'B0' | 'B1' | 'B2' | 'C0' | 'C1'
  | 'D0' | 'D1' | 'D2' | 'E0' | 'E1' | 'E2' | 'E3' | 'F0' | 'F1'
  | 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'H0' | 'H1' | 'H2' | 'I0' | 'J0' | 'K0' | 'K1' | 'K2';
const SHOT_DEF: [ShotId, number, Enter][] = [
  ['A0', -1, 'cut'], ['A1', 2, 'cut'], ['A2', 4, 'cut'], ['A3', 6, 'zoom'], ['A4', 9, 'swoop'], ['A5', 16, 'cut'],
  ['B0', 19, 'zoom'], ['B1', 22, 'cut'], ['B2', 30, 'swoop'], ['C0', 36, 'zoom'], ['C1', 45, 'cut'],
  ['D0', 49, 'swoop'], ['D1', 55, 'cut'], ['D2', 58, 'cut'],
  ['E0', 63, 'zoom'], ['E1', 68, 'cut'], ['E2', 73, 'cut'], ['E3', 80, 'swoop'], ['F0', 89, 'zoom'], ['F1', 95, 'cut'],
  ['G0', 102, 'cut'], ['G1', 104, 'zoom'], ['G2', 114, 'cut'], ['G3', 117, 'cut'], ['G4', 121, 'swoop'],
  ['H0', 127, 'zoom'], ['H1', 133, 'cut'], ['H2', 142, 'swoop'], ['I0', 149, 'zoom'], ['J0', 158, 'cut'],
  ['K0', 164, 'zoom'], ['K1', 171, 'swoop'], ['K2', 176, 'cut'],
];
export type Shot = {id: ShotId; s: number; e: number; enter: Enter; i: number};
export const SHOTS: Shot[] = SHOT_DEF.map(([id, w, enter], i) => {
  const s = w < 0 ? 0 : ws(w) - 0.06;
  const nx = SHOT_DEF[i + 1];
  const e = nx ? ws(nx[1]) - 0.06 : 999;
  return {id, s, e, enter, i};
});
export const shotAt = (t: number): Shot => {
  let r = SHOTS[0];
  for (const s of SHOTS) if (t >= s.s) r = s;
  return r;
};
export const S = (id: ShotId) => SHOTS.find((s) => s.id === id)!;

/* ---------------- wave model (mirrored in GLSL) ---------------- */
export type WaveP = {
  A: number; zc: number; S: number; L: number; peel: number; chop: number; opacity: number;
  pulseZ: number; pulseOn: number; sineA: number; seabed: number; grid: number; curl: number; clip: number;
};
const base: WaveP = {A: 1.2, zc: -6, S: 0.3, L: 3.2, peel: 0, chop: 1, opacity: 1, pulseZ: -99, pulseOn: 0, sineA: 0, seabed: 0, grid: 1, curl: 0, clip: 99};
export const SINE_K = (2 * Math.PI) / 6;
export const SINE_W = (2 * Math.PI) / 2.6;

export const waveAt = (t: number): WaveP => {
  const sh = shotAt(t);
  const tau = t - sh.s;
  const d = sh.e - sh.s;
  const p = clamp01(tau / d);
  const w: WaveP = {...base};
  switch (sh.id) {
    case 'A0': case 'A1': case 'A2':
      w.A = 1.4; w.zc = -9 + 2.2 * t; w.S = 0.35; break;
    case 'A3':
      w.A = 0.5; w.zc = -10; w.chop = 1.3; break;
    case 'A4': case 'A5':
      w.A = 2.4; w.S = 0.8; w.zc = 0 + 1.2 * (t - S('A4').s); w.peel = 0.25; break;
    case 'B0':
      w.A = 0.35; w.zc = -12; w.chop = 1.6; break;
    case 'B1': case 'B2':
      w.A = 1.9; w.S = 0.2; w.L = 2.6; w.zc = -9 + 2.6 * (t - S('B1').s); w.chop = 0.6;
      w.clip = 3.2;
      if (sh.id === 'B2') { w.pulseZ = -6.5 + 5.0 * tau; w.pulseOn = Math.min(1, tau * 4); w.A = 1.6; w.zc = w.pulseZ; }
      break;
    case 'C0': case 'C1':
      w.A = 0; w.sineA = 0.6; w.chop = 0.15; w.opacity = 0.5; w.grid = 0.4; w.clip = 2.8; break;
    case 'D0': case 'D1': case 'D2': {
      const t0 = S('D0').s;
      const k = clamp01((t - t0) / (S('E0').s - t0));
      // slows down as it shoals: position eased
      w.zc = -10 + 15 * (1 - Math.pow(1 - k, 1.6));
      w.A = mix(1.0, 2.6, Math.pow(ease(t, S('D2').s, 1.6), 1));
      w.A = Math.max(w.A, mix(1.0, 1.3, k));
      w.S = mix(0.15, 0.92, ease(t, S('D2').s - 0.2, 1.8));
      w.L = mix(3.8, 2.6, k);
      w.opacity = 0.6; w.seabed = 1; w.chop = 0.5; w.clip = 4;
      break;
    }
    case 'E0': case 'E1':
      w.A = 2.1; w.S = 0.6; w.zc = -9 + 1.6 * (t - S('E0').s); break;
    case 'E2':
      w.A = 2.4; w.S = 0.7; w.zc = -9 + 1.6 * (t - S('E0').s); break;
    case 'E3': {
      // wave passes under the swimmer at z~0
      w.A = 2.2; w.S = 0.45; w.zc = mix(-6, 7, (tau / d)); w.clip = 2.6; break;
    }
    case 'F0': case 'F1': {
      w.A = 2.8; w.S = 0.95; w.zc = 0; w.peel = 0; w.clip = 2.6;
      w.curl = sh.id === 'F0' ? 0.25 + 0.25 * p : mix(0.5, 1.0, ease(t, ws(97) - 0.05, 1.0));
      break;
    }
    case 'G0':
      w.A = 0.4; w.zc = -14; w.chop = 0.8; break;
    case 'G1': {
      const t0 = S('G1').s;
      w.A = 2.0; w.S = 0.55; w.zc = mix(-9, -1.6, ease(t, t0, S('G2').s - t0 + 0.2)); break;
    }
    case 'G2': case 'G3':
      w.A = mix(2.1, 2.5, clamp01((t - S('G2').s) / 2.3)); w.S = mix(0.6, 0.85, clamp01((t - S('G2').s) / 2.3)); w.zc = -1.4 + 0.6 * (t - S('G2').s); break;
    case 'G4':
      w.A = 2.6; w.S = 0.9; w.zc = 0 + 0.6 * tau; w.peel = 0.1; break;
    case 'H0': case 'H1':
      w.A = 2.6; w.S = 0.85; w.zc = 0; w.peel = 0.2; break;
    case 'H2': case 'I0':
      w.A = 2.6; w.S = 0.85; w.zc = 0; w.peel = 0.3; break;
    case 'J0':
      w.A = 1.8; w.S = 0.6; w.zc = -4 + 1.0 * tau; break;
    case 'K0': case 'K1': case 'K2':
      w.A = 2.7; w.S = 0.88; w.zc = 0; w.peel = 0.3;
      if (sh.id === 'K1') { w.pulseOn = Math.min(1, tau * 2); w.pulseZ = -10 + 6 * tau; }
      break;
  }
  return w;
};

// JS mirror of the vertex shader height (no chop for stability of placement unless asked)
export const swellU = (w: WaveP, x: number, z: number) => z - w.zc - w.peel * x;
export const heightAt = (w: WaveP, x: number, z: number, t: number, withChop = true) => {
  const u = swellU(w, x, z);
  const wf = w.L * (1 - 0.6 * w.S);
  const wid = u < 0 ? w.L * 1.35 : wf;
  const g = Math.exp(-(u / wid) * (u / wid));
  let y = w.A * g * (1 + 0.1 * Math.sin(x * 0.25 + t * 0.3));
  y += 0.18 * Math.sin(0.33 * z - 1.0 * t) + 0.1 * Math.sin(0.21 * x + 0.27 * z - 0.7 * t);
  y += w.sineA * Math.cos(SINE_K * z - SINE_W * t);
  if (withChop) {
    y += w.chop * (0.07 * Math.sin(0.9 * x + 1.3 * z - 1.6 * t) + 0.05 * Math.sin(-1.4 * x + 0.7 * z - 2.1 * t + 1.0) + 0.035 * Math.sin(2.3 * x + 2.9 * z - 3.1 * t));
  }
  return y;
};
// forward lean offset applied in z (crest pushes toward +z)
export const dzAt = (w: WaveP, x: number, z: number) => {
  const u = swellU(w, x, z);
  const wf = w.L * (1 - 0.6 * w.S);
  const q = (u + 0.35 * wf) / (0.8 * wf + 0.4);
  return w.S * w.S * w.A * 0.4 * Math.exp(-q * q);
};
export const surf = (w: WaveP, x: number, z: number, t: number): V3 => [x, heightAt(w, x, z, t), z + dzAt(w, x, z)];
// position on the front face at fraction f (0 = crest, 1 = trough), returns world point
export const faceZ = (w: WaveP, f: number) => w.zc + mix(0.15, w.L * (1 - 0.6 * w.S) * 1.25, f);

/* ---------------- surfer ---------------- */
export type Pose = {
  vis: number; pos: V3; yaw: number; pitch: number; roll: number;
  armL: number; armR: number; stroke: number; kick: number; knee: number; tumble: number; gear: number; fins: number; ghost: number;
  align: number; q: [number, number, number, number];
};
const P0: Pose = {vis: 0, pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, armL: 0, armR: 0, stroke: 0, kick: 0, knee: 0, tumble: 0, gear: 0, fins: 0, ghost: 0, align: 1, q: [0, 0, 0, 1]};

const onFace = (w: WaveP, x: number, f: number, t: number, lift = 0.12): V3 => {
  const z = faceZ(w, f) + w.peel * x;
  const p = surf(w, x, z, t);
  return [p[0], p[1] + lift, p[2]];
};
const slopePitch = (w: WaveP, x: number, f: number, t: number) => {
  const z = faceZ(w, f) + w.peel * x;
  const h1 = heightAt(w, x, z - 0.3, t, false), h2 = heightAt(w, x, z + 0.3, t, false);
  return Math.atan2(h1 - h2, 0.6); // positive = nose down toward +z
};

const poseRaw = (t: number): Pose => {
  const sh = shotAt(t);
  const tau = t - sh.s;
  const w = waveAt(t);
  const p: Pose = {...P0, vis: 1};
  const float = (x: number, z: number, lift = 0.1): V3 => [x, heightAt(w, x, z, t) + lift, z];
  switch (sh.id) {
    case 'A0': case 'A1': case 'A2': case 'B0': case 'B1': case 'B2': case 'C0': case 'C1': case 'D0': case 'D1': case 'D2': case 'G0': case 'J0':
      p.vis = 0; break;
    case 'A3':
      p.pos = float(0, 2, 0.05); p.yaw = 0.3 + 0.1 * tau; p.pitch = -0.15; p.roll = 0.08 * Math.sin(t * 2);
      p.armL = 0.5; p.armR = 0.5; p.kick = t * 3; p.knee = 0.3; break;
    case 'A4': case 'A5': case 'K0': case 'K1': case 'K2': case 'H2': {
      const t0 = sh.id === 'H2' ? S('H2').s : sh.id.startsWith('K') ? S('K0').s : S('A4').s;
      const x = -3 + 1.6 * (t - t0);
      const f = 0.42 + 0.08 * Math.sin((t - t0) * 1.3);
      p.pos = onFace(w, x, f, t);
      p.yaw = 1.3; p.pitch = slopePitch(w, x, f, t) * 0.8; p.roll = sh.id === 'H2' ? -0.4 * ease(t, ws(142), 0.5) : -0.28;
      p.armR = 1; p.armL = -0.2; p.knee = 0.05; p.kick = (t - t0) * 6; p.fins = sh.id.startsWith('K') ? 1 : 0; p.gear = sh.id.startsWith('K') ? 1 : 0;
      break;
    }
    case 'E0': case 'E1': case 'E2': {
      p.pos = float(0, 2.2, 0.05); p.yaw = 0; p.pitch = -0.08;
      const swim = sh.id === 'E0' ? 0 : clamp01((t - ws(70)) * 3);
      p.stroke = swim * (t - ws(70)) * 2.2; p.armL = swim > 0 ? 0 : 0.4; p.armR = p.armL; p.kick = t * (2 + 3 * swim); p.knee = 0.25;
      p.pos[2] += 0.5 * swim * Math.max(0, t - ws(70));
      break;
    }
    case 'E3': {
      const z = -0.5 + 0.7 * tau;
      p.pos = float(-2.95, z, 0.08); p.yaw = 0; p.pitch = -slopePitch(w, 0, 0, t) * 0 + Math.atan2(heightAt(w, 0, z - 0.4, t) - heightAt(w, 0, z + 0.4, t), 0.8) * 0.8;
      p.stroke = tau * 2.2; p.kick = t * 5; p.knee = 0.25; break;
    }
    case 'F0': case 'F1': {
      // near the lip; over the falls follows the curl
      const c = w.curl;
      const crestZ = w.zc + 0.2;
      const yTop = heightAt(w, 0, crestZ, t, false);
      if (sh.id === 'F0') {
        p.align = 0; p.pos = [-2.95, yTop - 0.1, crestZ + 0.1]; p.pitch = 0.7; p.yaw = 0; p.stroke = t * 2.4; p.kick = t * 6; p.knee = 0.3;
      } else {
        const k = ease(t, ws(97) - 0.05, 1.1);
        const R = w.A * 0.42;
        const ph = k * Math.PI * 1.15 * clamp01(c);
        p.pos = [-2.95, yTop - R * (1 - Math.cos(ph)) + 0.05, crestZ + 0.1 + R * Math.sin(ph) * 1.1];
        p.align = 0; p.tumble = k * Math.PI * 2.4; p.pitch = 0.7; p.armL = 1.2; p.armR = -1; p.kick = t * 8; p.knee = 0.8;
      }
      break;
    }
    case 'G1': {
      const z = 1.2 + 0.9 * tau;
      p.pos = float(0, z, 0.06); p.yaw = 0; p.pitch = -0.05; p.stroke = tau * 2.6; p.kick = t * 11; p.knee = 0.2; break;
    }
    case 'G2': case 'G3': {
      const t0 = S('G2').s;
      const z = 1.2 + 0.9 * (t - S('G1').s);
      const pp = float(0, z, 0.06);
      p.pos = pp; p.yaw = 0;
      p.pitch = Math.atan2(heightAt(w, 0, z - 0.4, t) - heightAt(w, 0, z + 0.4, t), 0.8) * 0.9;
      p.kick = t * 9; p.knee = 0.2;
      if (sh.id === 'G3') {
        // two strokes locked to "two" and "strokes"
        const s1 = ease(t, ws(118) - 0.1, 0.45), s2 = ease(t, ws(120) - 0.1, 0.45);
        p.stroke = (s1 + s2) * Math.PI;
      } else p.stroke = 0.3 * (t - t0);
      break;
    }
    case 'G4': {
      const k = ease(t, ws(122) - 0.1, 1.2);
      const f = mix(0.02, 0.55, k);
      const x = mix(0, -1.2, k);
      p.pos = onFace(w, x, f, t); p.yaw = mix(0, 1.1, k); p.pitch = slopePitch(w, x, f, t) * 0.9; p.armR = k; p.armL = -0.2 * k; p.knee = 0.1;
      p.kick = t * 7; p.stroke = 0; break;
    }
    case 'H0': case 'H1': {
      const t0 = S('H0').s;
      const x = -1.2 + 0.25 * (t - t0);
      const f = 0.5;
      p.pos = onFace(w, x, f, t); p.yaw = 1.15; p.pitch = slopePitch(w, x, f, t) * 0.8; p.roll = -0.2;
      p.armR = sh.id === 'H1' ? mix(0.35, 1, ease(t, ws(137), 0.4)) : 0.35; p.armL = -0.25;
      p.knee = sh.id === 'H1' ? mix(0.6, 0, ease(t, ws(140), 0.4)) : 0.6; p.kick = (t - t0) * 3;
      p.ghost = sh.id === 'H0' ? 1 - ease(t, ws(131), 0.6) * 0.0 : 0;
      break;
    }
    case 'I0': {
      const t0 = S('I0').s;
      const x = -1 + 0.9 * (t - t0);
      const f = 0.45;
      p.pos = onFace(w, x, f, t); p.yaw = 1.25; p.pitch = slopePitch(w, x, f, t) * 0.8; p.roll = -0.3;
      p.armR = 1; p.armL = -0.2; p.knee = 0.05; p.kick = (t - t0) * 6;
      p.gear = ease(t, ws(150) - 0.05, 0.35); p.fins = ease(t, ws(153) - 0.05, 0.35);
      break;
    }
  }
  return p;
};

const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
export const poseAt = (t: number): Pose => {
  const p = poseRaw(t);
  if (p.vis <= 0) return p;
  if (p.align > 0) {
    const w = waveAt(t);
    const x = p.pos[0], z = p.pos[2], e = 0.12;
    const P = surf(w, x, z, t), Px = surf(w, x + e, z, t), Pz = surf(w, x, z + e, t);
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(Pz[0] - P[0], Pz[1] - P[1], Pz[2] - P[2]), new THREE.Vector3(Px[0] - P[0], Px[1] - P[1], Px[2] - P[2])).normalize();
    // soften normal toward up so the figure doesn't look glued to a vertical wall
    n.lerp(new THREE.Vector3(0, 1, 0), 0.25).normalize();
    const f0 = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const f = f0.clone().sub(n.clone().multiplyScalar(f0.dot(n))).normalize();
    const r = new THREE.Vector3().crossVectors(n, f).normalize();
    _m.makeBasis(r, n, f);
    _q.setFromRotationMatrix(_m);
    const extra = new THREE.Quaternion().setFromEuler(_e.set(p.pitch * 0.25, 0, p.roll, 'XYZ'));
    _q.multiply(extra);
    p.pos = [P[0] + n.x * 0.14, P[1] + n.y * 0.14, P[2] + n.z * 0.14];
  } else {
    _q.setFromEuler(_e.set(p.pitch, p.yaw, p.roll, 'YXZ'));
  }
  p.q = [_q.x, _q.y, _q.z, _q.w];
  return p;
};

/* ---------------- camera ---------------- */
export type Cam = {pos: V3; tgt: V3; fov: number; shake?: number};
const orbit = (tgt: V3, r: number, yawDeg: number, pitchDeg: number): V3 => {
  const y = (yawDeg * Math.PI) / 180, pt = (pitchDeg * Math.PI) / 180;
  return [tgt[0] + r * Math.cos(pt) * Math.sin(y), tgt[1] + r * Math.sin(pt), tgt[2] + r * Math.cos(pt) * Math.cos(y)];
};

const camRaw = (sh: Shot, t: number): Cam => {
  const tau = t - sh.s;
  const d = sh.e - sh.s;
  const p = clamp01(tau / d);
  const pose = poseAt(Math.min(Math.max(t, sh.s), sh.e - 0.001));
  const sp = pose.pos;
  switch (sh.id) {
    case 'A0': return {pos: [mix(-1, 0.4, p), 2.6, mix(10, 9.2, p)], tgt: [0, 0.6, 0], fov: 46};
    case 'A1': return {pos: [mix(9.5, 9, p), 1.6, mix(1.5, 2.5, p)], tgt: [0, 0.7, -1], fov: 40};
    case 'A2': return {pos: [mix(-3.5, -2.6, p), 0.7, 6.5], tgt: [2, 1.1, -3], fov: 44};
    case 'A3': return {pos: orbit(sp, mix(3.6, 3.3, p), mix(35, 50, p), 18), tgt: [sp[0], sp[1] + 0.05, sp[2]], fov: 36};
    case 'A4': return {pos: orbit(sp, 7.5, mix(-40, -15, p), mix(14, 20, p)), tgt: [sp[0] + 0.5, sp[1], sp[2] - 0.8], fov: 44};
    case 'A5': return {pos: orbit(sp, mix(6.2, 5.6, p), mix(-10, 20, p), 26), tgt: sp, fov: 42};
    case 'B0': return {pos: [0, mix(1.4, 1.2, p), mix(3.2, 2.8, p)], tgt: [0, 0, -2], fov: 40};
    case 'B1': return {pos: [-24, 1.8, mix(0.5, 0, p)], tgt: [0, 0.2, 0], fov: 38};
    case 'B2': return {pos: [-23, 2.2, mix(-1.5, -0.5, p)], tgt: [0, 0.0, -1], fov: 38};
    case 'C0': return {pos: orbit([0, -1.6, 0], 15, mix(-90, -62, p), mix(4, 14, p)), tgt: [0, -1.8, 0], fov: 38};
    case 'C1': return {pos: orbit([0, -0.6, 0.0], mix(7.4, 6.8, p), mix(-70, -55, p), 10), tgt: [0, -0.7, 0.0], fov: 36};
    case 'D0': return {pos: [mix(-14, -13, p), mix(7.5, 6.8, p), mix(-6, -4, p)], tgt: [0, -1.5, 1], fov: 44};
    case 'D1': {
      const zc = waveAt(t).zc;
      return {pos: [-11, 3.6, zc - 2.5], tgt: [0, -0.2, zc + 1.5], fov: 42};
    }
    case 'D2': {
      const zc = waveAt(t).zc;
      return {pos: [-10.5, mix(1.0, 1.4, p), zc + 1.0], tgt: [0, 0.6, zc + 0.6], fov: 40};
    }
    case 'E0': return {pos: orbit(sp, mix(5, 4.4, p), mix(150, 140, p), 22), tgt: [sp[0], sp[1] + 0.3, sp[2] - 0.6], fov: 42};
    case 'E1': return {pos: orbit(sp, 5.6, mix(120, 100, p), 20), tgt: [sp[0], sp[1] + 0.2, sp[2] - 0.5], fov: 40};
    case 'E2': return {pos: orbit(sp, 3.2, mix(60, 50, p), 6), tgt: [sp[0], sp[1] + 0.9, sp[2] - 2.0], fov: 46};
    case 'E3': return {pos: [-16, 1.9, mix(0.4, 1.6, p)], tgt: [0, 0.9, 0.8], fov: 38};
    case 'F0': return {pos: [-13, mix(2.2, 2.0, p), mix(0.6, 1.0, p)], tgt: [0, 1.3, 1.0], fov: 38};
    case 'F1': return {pos: [mix(-12.5, -11.5, p), 1.7, mix(1.0, 1.6, p)], tgt: [0, 1.0, 1.4], fov: 40, shake: ease(t, ws(99), 0.2) * (1 - ease(t, ws(101), 0.6))};
    case 'G0': return {pos: [0, mix(6, 5.6, p), 4], tgt: [0, 0, -1], fov: 44};
    case 'G1': return {pos: orbit(sp, 5.6, mix(-125, -110, p), 16), tgt: [sp[0], sp[1] + 0.3, sp[2] - 1.2], fov: 42};
    case 'G2': return {pos: orbit(sp, mix(4.2, 3.8, p), -95, 12), tgt: [sp[0], sp[1] + 0.1, sp[2]], fov: 40};
    case 'G3': return {pos: orbit(sp, 3.6, mix(-60, -45, p), 24), tgt: sp, fov: 38};
    case 'G4': return {pos: orbit(sp, mix(5.5, 4.6, p), mix(-60, -10, p), mix(35, 12, p)), tgt: sp, fov: 42};
    case 'H0': return {pos: orbit(sp, mix(4.0, 3.7, p), mix(-10, 5, p), 16), tgt: [sp[0], sp[1] + 0.05, sp[2]], fov: 34};
    case 'H1': return {pos: orbit(sp, mix(4.2, 3.9, p), mix(-60, -20, p), 26), tgt: sp, fov: 36};
    case 'H2': return {pos: orbit(sp, 6.2, mix(-25, 0, p), 16), tgt: [sp[0] + 0.8, sp[1], sp[2]], fov: 42};
    case 'I0': return {pos: orbit(sp, mix(4.6, 4.2, p), mix(-20, 5, p), 18), tgt: sp, fov: 38};
    case 'J0': return {pos: [mix(-2, 0, p), 3.5, 9], tgt: [0, 0.5, 0], fov: 44};
    case 'K0': return {pos: orbit(sp, mix(8, 5.5, p), mix(-50, 10, p), mix(30, 14, p)), tgt: sp, fov: 42};
    case 'K1': return {pos: orbit(sp, mix(7, 9, p), mix(-20, -35, p), 22), tgt: [sp[0], sp[1] - 0.4, sp[2]], fov: 42};
    case 'K2': return {pos: orbit(sp, mix(9, 10, p), -30, 24), tgt: [sp[0], sp[1] + 1.2, sp[2]], fov: 42};
  }
};

/** camRaw + frame-driven dolly (4-6% push over the shot) + slow handheld-free orbital drift so no shot is static */
const camShot = (sh: Shot, t: number): Cam => {
  const c = camRaw(sh, t);
  const p = clamp01((t - sh.s) / Math.max(0.3, sh.e - sh.s));
  const dir: V3 = [c.tgt[0] - c.pos[0], c.tgt[1] - c.pos[1], c.tgt[2] - c.pos[2]];
  const dist = Math.hypot(dir[0], dir[1], dir[2]);
  const push = 0.055 * p;
  const k = dist / 7;
  const drift: V3 = [0.22 * k * Math.sin(0.41 * t + sh.i), 0.12 * k * Math.sin(0.57 * t + 1 + sh.i), 0.18 * k * Math.sin(0.33 * t + 2)];
  return {...c, pos: [c.pos[0] + dir[0] * push + drift[0], c.pos[1] + dir[1] * push + drift[1], c.pos[2] + dir[2] * push + drift[2]],
    tgt: [c.tgt[0] + drift[0] * 0.3, c.tgt[1] + drift[1] * 0.3, c.tgt[2] + drift[2] * 0.3]};
};

export const camAt = (t: number): Cam => {
  const sh = shotAt(t);
  let c = camShot(sh, t);
  const tau = t - sh.s;
  // swoop from previous shot end
  if (sh.enter === 'swoop' && sh.i > 0 && tau < 0.9) {
    const prev = SHOTS[sh.i - 1];
    const pc = camShot(prev, prev.e - 0.001);
    const k = EASE(clamp01(tau / 0.9));
    c = {pos: lerp3(pc.pos, c.pos, k), tgt: lerp3(pc.tgt, c.tgt, k), fov: mix(pc.fov, c.fov, k)};
  }
  // zoom-through: entering shot starts tight then opens (exponential)
  if (sh.enter === 'zoom' && tau < 0.4) {
    const k = clamp01(tau / 0.4);
    const e = 1 - Math.pow(1 - k, 3);
    const dir = [c.tgt[0] - c.pos[0], c.tgt[1] - c.pos[1], c.tgt[2] - c.pos[2]];
    const push = (1 - e) * 0.55;
    c = {...c, pos: [c.pos[0] + dir[0] * push, c.pos[1] + dir[1] * push, c.pos[2] + dir[2] * push], fov: c.fov * (1 + 0.25 * (1 - e))};
  }
  // leaving into a zoom: exponential push into target in last 0.3s
  const nx = SHOTS[sh.i + 1];
  if (nx && nx.enter === 'zoom' && sh.e - t < 0.3) {
    const k = clamp01(1 - (sh.e - t) / 0.3);
    const e = k * k * k;
    const dir = [c.tgt[0] - c.pos[0], c.tgt[1] - c.pos[1], c.tgt[2] - c.pos[2]];
    c = {...c, pos: [c.pos[0] + dir[0] * e * 0.7, c.pos[1] + dir[1] * e * 0.7, c.pos[2] + dir[2] * e * 0.7], fov: c.fov * (1 - 0.35 * e)};
  }
  if (c.shake) {
    const s = c.shake * 0.08;
    c = {...c, pos: [c.pos[0] + s * Math.sin(t * 61), c.pos[1] + s * Math.sin(t * 47 + 1), c.pos[2]]};
  }
  return c;
};

/** zoom-through intensity for 2D overlays (radial blur/flash) */
export const zoomFx = (t: number) => {
  const sh = shotAt(t);
  const tau = t - sh.s;
  let v = 0;
  if (sh.enter === 'zoom' && tau < 0.25) v = 1 - tau / 0.25;
  const nx = SHOTS[sh.i + 1];
  if (nx && nx.enter === 'zoom' && sh.e - t < 0.2) v = Math.max(v, 1 - (sh.e - t) / 0.2);
  return v;
};

/* ---------------- projection ---------------- */
const pcam = new THREE.PerspectiveCamera(45, 720 / 1280, 0.1, 400);
const tmp = new THREE.Vector3();
export const setupCam = (cam: THREE.PerspectiveCamera, c: Cam) => {
  cam.fov = c.fov; cam.aspect = 720 / 1280; cam.near = 0.1; cam.far = 400;
  cam.position.set(c.pos[0], c.pos[1], c.pos[2]);
  cam.up.set(0, 1, 0);
  cam.lookAt(c.tgt[0], c.tgt[1], c.tgt[2]);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
};
export const project = (t: number, p: V3): {x: number; y: number; z: number} => {
  setupCam(pcam, camAt(t));
  tmp.set(p[0], p[1], p[2]).project(pcam);
  return {x: (tmp.x + 1) * 360, y: (1 - tmp.y) * 640, z: tmp.z};
};

/* ---------------- surfer joint helper (for callouts) ---------------- */
// local offsets in the figure frame (head toward +z local)
export const figurePoint = (pose: Pose, local: V3): V3 => {
  const o = new THREE.Object3D();
  o.position.set(...pose.pos);
  o.quaternion.set(...pose.q);
  o.updateMatrixWorld(true);
  const v = new THREE.Vector3(...local).applyMatrix4(o.matrixWorld);
  return [v.x, v.y, v.z];
};
