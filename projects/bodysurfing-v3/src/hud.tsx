// 3D HUD: every callout, gauge, card and title is a beveled, extruded, studio-lit mesh in its own
// transparent WebGL layer (so the 3D stage's DoF blur never softens labels). Units: 1 = 1 screen px at z=0.
import React, {useLayoutEffect} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import {useCurrentFrame} from 'remotion';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {TextGeometry} from 'three/examples/jsm/geometries/TextGeometry.js';
import {FontLoader} from 'three/examples/jsm/loaders/FontLoader.js';
import fontJson from 'three/examples/fonts/helvetiker_bold.typeface.json';
import {C, FPS, MONO, SANS} from './lib';
import {El, elementsAt, pop, prog} from './spec';
import {clamp01, mix, shotAt} from './world';

const FONT = new FontLoader().parse(fontJson as any);
const FOV = 28;
const D = 640 / Math.tan(((FOV / 2) * Math.PI) / 180);

/* ---------------- camera + screen mapping ---------------- */
let CAM: THREE.PerspectiveCamera;
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
/** world point (HUD space) that lands exactly on screen pixel (x,y), on the plane z=zp */
const S2W = (x: number, y: number, zp = 0): THREE.Vector3 => {
  _v.set(x / 360 - 1, 1 - y / 640, 0.5).unproject(CAM);
  _d.copy(_v).sub(CAM.position).normalize();
  const k = (zp - CAM.position.z) / _d.z;
  return CAM.position.clone().addScaledVector(_d, k);
};
const hudCam = (cam: THREE.PerspectiveCamera, t: number) => {
  const sh = shotAt(t);
  const p = clamp01((t - sh.s) / Math.max(0.3, sh.e - sh.s));
  // frame-driven orbit + dolly so HUD props always show parallax / side faces
  const yaw = (3.2 * Math.sin(0.45 * t + sh.i * 1.7) + (sh.i % 2 ? 2.2 : -2.2) * (p - 0.5)) * Math.PI / 180;
  const pitch = (2.4 * Math.sin(0.37 * t + 1 + sh.i) - 1.2) * Math.PI / 180;
  const dist = D * (1.03 - 0.045 * p);
  cam.fov = FOV; cam.aspect = 720 / 1280; cam.near = 60; cam.far = 9000;
  cam.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
};

/* ---------------- materials & text ---------------- */
const MAT: Record<string, THREE.Material> = {};
const slabMat = (bg = '#17181f') => (MAT['slab' + bg] ??= new THREE.MeshStandardMaterial({color: bg, metalness: 0.35, roughness: 0.36}));
const rimMat = (c: string) => (MAT['rim' + c] ??= new THREE.MeshStandardMaterial({color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.2}));
const glowMat = (c: string, k = 0.9) => (MAT['glow' + c + k] ??= new THREE.MeshStandardMaterial({color: c, emissive: c, emissiveIntensity: k, roughness: 0.3, metalness: 0.1}));
const solidMat = (c: string, rough = 0.4, metal = 0.15) => (MAT['solid' + c + rough + metal] ??= new THREE.MeshStandardMaterial({color: c, roughness: rough, metalness: metal}));
const GEO: Record<string, THREE.BufferGeometry> = {};
const rbox = (w: number, h: number, d: number, r = 10, seg = 4) => (GEO[`rb${w}|${h}|${d}|${r}`] ??= new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.1, h / 2 - 0.1, d / 2 - 0.1)));
const SPH = new THREE.SphereGeometry(1, 24, 18);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
const fontsReady = () => typeof document !== 'undefined' && document.fonts && document.fonts.status === 'loaded';

type TT = {tex: THREE.CanvasTexture; w: number; h: number};
const TEX: Record<string, TT> = {};
const textTex = (text: string, size: number, color: string, weight = 700, family = MONO): TT => {
  const key = `${text}|${size}|${color}|${weight}|${family}`;
  if (TEX[key]) return TEX[key];
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d')!;
  const font = `${weight} ${size * 2}px ${family}`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width / 2) + 8, h = Math.ceil(size * 1.4);
  cv.width = w * 2; cv.height = h * 2;
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, cv.width / 2, cv.height / 2 + size * 0.08);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const r = {tex, w, h};
  if (fontsReady()) TEX[key] = r;
  return r;
};
const PLANE = new THREE.PlaneGeometry(1, 1);
const textMesh = () => new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false}));
const setText = (m: THREE.Mesh, text: string, size: number, color: string, weight = 700, family = MONO) => {
  const tt = textTex(text, size, color, weight, family);
  const mat = m.material as THREE.MeshBasicMaterial;
  if (mat.map !== tt.tex) { mat.map = tt.tex; mat.needsUpdate = true; }
  m.scale.set(tt.w, tt.h, 1);
  return tt;
};

/** beveled slab with an emissive rim ring behind its edge */
const makeSlab = (w: number, h: number, color: string, depth = 18, bg?: string) => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(rbox(w, h, depth, 12), slabMat(bg));
  const rim = new THREE.Mesh(rbox(w + 5, h + 5, depth * 0.55, 13), rimMat(color));
  rim.position.z = -depth * 0.12;
  g.add(rim, body);
  return g;
};
const placeCyl = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
  const d = b.clone().sub(a);
  const L = d.length();
  m.visible = L > 0.5;
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.scale.set(r, Math.max(0.01, L), r);
};
const hashS = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000; return h / 1000; };

/* ---------------- glyph builders ---------------- */
const checkTube = (scale: number, color: string) => {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const p = [[-20, -2], [-6, -16], [22, 14]].map(([x, y]) => new THREE.Vector3(x * scale, y * scale, 0));
  path.add(new THREE.LineCurve3(p[0], p[1])); path.add(new THREE.LineCurve3(p[1], p[2]));
  const geo = new THREE.TubeGeometry(path as any, 40, 4.6 * scale, 10, false);
  return new THREE.Mesh(geo, glowMat(color, 0.8));
};
const setTubeDraw = (m: THREE.Mesh, p: number) => { m.geometry.setDrawRange(0, Math.floor(clamp01(p) * 40) * 10 * 6); m.visible = p > 0.01; };
const xBars = (scale: number, color: string) => {
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    const b = new THREE.Mesh(rbox(9, 48, 9, 4), glowMat(color, 0.8));
    b.rotation.z = s * Math.PI / 4; b.scale.setScalar(scale);
    g.add(b);
  }
  return g;
};
const text3dGeo = (s: string, size: number, depth: number) =>
  (GEO[`t3|${s}|${size}|${depth}`] ??= (() => {
    const g = new TextGeometry(s, {font: FONT, size, depth, curveSegments: 6, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: size * 0.025, bevelSegments: 3});
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -depth / 2);
    return g;
  })());

/* ---------------- node builders ---------------- */
type Node = {g: THREE.Group; up: (e: El, t: number) => void};

const buildCallout = (e0: El): Node => {
  const g = new THREE.Group();
  const dot = new THREE.Mesh(SPH, glowMat(e0.color, 1.0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(11, 1.4, 8, 40), new THREE.MeshStandardMaterial({color: e0.color, emissive: e0.color, emissiveIntensity: 0.8, transparent: true}));
  const lead = new THREE.Mesh(CYL, glowMat(e0.color, 0.7));
  const sg = new THREE.Group();
  const slab = makeSlab(e0.w, e0.h, e0.color);
  const tm = textMesh(); tm.position.z = 9.6;
  sg.add(slab, tm);
  g.add(dot, ring, lead, sg);
  const h = hashS(e0.key);
  return {g, up: (e, t) => {
    const dp = pop(t, e.s);
    const a = S2W(e.ax, e.ay, 0);
    dot.position.copy(a); dot.scale.setScalar(6 * dp * (1 - e.out));
    ring.position.copy(a); const ph = (t * 1.5) % 1;
    ring.scale.setScalar(dp * (1 + 0.5 * ph) * (1 - e.out)); (ring.material as THREE.MeshStandardMaterial).opacity = 0.6 * (1 - ph);
    const line = prog(t, e.s + 0.04, 0.2);
    const end = S2W(e.lx, e.ly, 36);
    placeCyl(lead, a, a.clone().lerp(end, line), 1.5 * (1 - e.out));
    const p2 = e.snap ? 1 : prog(t, e.s + 0.12, 0.25);
    sg.visible = p2 > 0.001;
    sg.position.copy(S2W(e.sx, e.ly, 40));
    sg.scale.setScalar((0.55 + 0.45 * p2) * (1 - e.out) + 0.0001);
    sg.rotation.set((1 - p2) * 1.2 + 0.06 * Math.sin(t * 1.3 + h * 6), 0.08 * Math.sin(t * 0.9 + h * 9), 0);
    setText(tm, e.text, e.size, e.color);
  }};
};

const buildIcon = (kind: string, color: string, s: number) => {
  const g = new THREE.Group();
  if (kind === 'lock') {
    const body = new THREE.Mesh(rbox(26 * s, 20 * s, 12 * s, 4), glowMat(C.sky, 0.5)); body.position.y = -5 * s;
    const sh = new THREE.Mesh(new THREE.TorusGeometry(8 * s, 2.6 * s, 10, 24, Math.PI), solidMat('#cbd5e1', 0.25, 0.8)); sh.position.y = 5 * s; sh.name = 'shackle';
    g.add(body, sh);
  } else if (kind === 'warn') {
    const tri = new THREE.Mesh(new THREE.CylinderGeometry(19 * s, 19 * s, 10 * s, 3), glowMat(color, 0.6)); tri.rotation.set(Math.PI / 2, 0, 0); tri.rotation.y = 0;
    tri.rotateOnAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    const bar = new THREE.Mesh(rbox(4 * s, 12 * s, 4 * s, 1.5), solidMat('#0f0f0f')); bar.position.set(0, 2 * s, 6 * s);
    const dt = new THREE.Mesh(SPH, solidMat('#0f0f0f')); dt.scale.setScalar(2.4 * s); dt.position.set(0, -8 * s, 6 * s);
    g.add(tri, bar, dt);
  } else if (kind === 'check') {
    const c = checkTube(0.7 * s, color); c.name = 'tube'; g.add(c);
  } else if (kind === 'x') {
    g.add(xBars(0.6 * s, color));
  }
  return g;
};

const buildSlab = (e0: El): Node => {
  const g = new THREE.Group();
  const slab = makeSlab(e0.w, e0.h, e0.color, 20, e0.bg);
  const tm = textMesh(); tm.position.set(e0.iw / 2, 0, 10.6);
  g.add(slab, tm);
  let icon: THREE.Group | null = null;
  if (e0.icon) { icon = buildIcon(e0.icon, e0.color, e0.h / 46); icon.position.set(-e0.w / 2 + e0.iw * 0.62, 0, 14); g.add(icon); }
  const h = hashS(e0.key);
  return {g, up: (e, t) => {
    const p = pop(t, e.s);
    const f = prog(t, e.s, 0.35);
    const out = e.e < 900 ? prog(t, e.e - 0.15, 0.15) : 0;
    g.position.copy(S2W(e.x, e.y, 50));
    g.scale.setScalar(Math.max(0.0001, p * (1 - out)));
    g.rotation.set((1 - f) * 1.3 + 0.05 * Math.sin(t * 1.1 + h * 5), 0.1 * Math.sin(t * 0.8 + h * 7), e.tilt);
    setText(tm, e.text, e.size, e.color);
    if (icon) {
      const sh = icon.getObjectByName('shackle'); if (sh) sh.position.y = (e.h / 46) * (5 + 4 * prog(t, e.s + 0.3, 0.3));
      const tb = icon.getObjectByName('tube') as THREE.Mesh | undefined; if (tb) setTubeDraw(tb, prog(t, e.s + 0.08, 0.25));
      icon.rotation.y = 0.35 * Math.sin(t * 2 + h * 3);
    }
  }};
};

const buildMark = (e0: El): Node => {
  const g = new THREE.Group();
  const col = e0.kind === 'check' ? C.green : C.red;
  const s = e0.size / 100;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(44 * s, 44 * s, 14 * s, 48), slabMat('#121317')); disc.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(44 * s, 3.6 * s, 12, 56), rimMat(col));
  g.add(disc, rim);
  let tube: THREE.Mesh | null = null, xs: THREE.Group | null = null;
  if (e0.kind === 'check') { tube = checkTube(s * 1.25, col); tube.position.z = 9 * s; g.add(tube); }
  else { xs = xBars(s * 1.15, col); xs.position.z = 9 * s; g.add(xs); }
  return {g, up: (e, t) => {
    const p = pop(t, e.s);
    const draw = prog(t, e.s + 0.05, 0.22);
    g.position.copy(S2W(e.x, e.y, 60));
    g.scale.setScalar(Math.max(0.0001, p));
    g.rotation.set(0.15 * Math.sin(t * 1.2), (1 - prog(t, e.s, 0.4)) * Math.PI * 0.9 + 0.2 * Math.sin(t * 0.9), 0);
    if (tube) setTubeDraw(tube, draw);
    if (xs) { xs.children[0].scale.setScalar(Math.max(0.0001, Math.min(1, draw * 2)) * s * 1.15); xs.children[1].scale.setScalar(Math.max(0.0001, (draw - 0.5) * 2) * s * 1.15); }
  }};
};

const buildBars = (e0: El): Node => {
  const g = new THREE.Group();
  const {w, h} = e0;
  g.add(makeSlab(w, h, C.hair.startsWith('rgba') ? '#3a3f4b' : C.hair, 22));
  const title = textMesh(); g.add(title);
  const trackL = -w / 2 + 126, trackR = w / 2 - 140, trackW = trackR - trackL;
  const rows = e0.rows.map((r: any, i: number) => {
    const y = h / 2 - 62 - i * 44;
    const lab = textMesh(); lab.position.set(-w / 2 + 64, y, 11.5);
    const tr = new THREE.Mesh(rbox(trackW, 16, 10, 6), solidMat('#24252c', 0.6));
    tr.position.set(trackL + trackW / 2, y, 12);
    const fill = new THREE.Mesh(rbox(trackW, 16, 16, 7), glowMat(r.color, 0.75));
    const tag = textMesh(); tag.position.set(trackR + 70, y, 11.5);
    g.add(lab, tr, fill, tag);
    return {lab, tr, fill, tag, y};
  });
  return {g, up: (e, t) => {
    const p = prog(t, e.s, 0.35);
    const o = e.out < 900 ? 1 - prog(t, e.out, 0.2) : 1;
    g.position.copy(S2W(e.x + w / 2, e.y + h / 2, 30));
    g.scale.setScalar(Math.max(0.0001, (0.88 + 0.12 * p) * o * (p > 0 ? 1 : 0)));
    g.rotation.set(0.5 * (1 - p) - 0.16 + 0.03 * Math.sin(t * 0.8), 0.05 * Math.sin(t * 0.6), 0);
    const tt = setText(title, e.title, 17, '#b8c0cc'); title.position.set(-w / 2 + 18 + tt.w / 2, h / 2 - 24, 11.5);
    e.rows.forEach((r: any, i: number) => {
      const R = rows[i];
      const rp = prog(t, r.s, 0.3);
      setText(R.lab, r.label, 19, r.color);
      R.lab.visible = rp > 0.01; R.tr.visible = rp > 0.01;
      const f = Math.max(0.02, r.f * rp);
      R.fill.scale.set(f, 1, 1); R.fill.position.set(trackL + (trackW * f) / 2, R.y, 14 + 3 * rp);
      R.fill.visible = rp > 0.01;
      const tagOn = r.tag && r.tagOn !== undefined && t >= r.tagOn;
      R.tag.visible = !!tagOn;
      if (tagOn) { setText(R.tag, r.tag, 18, r.color); const q = pop(t, r.tagOn); R.tag.scale.multiplyScalar(Math.max(0.001, q)); }
    });
  }};
};

const buildTiming = (e0: El): Node => {
  const g = new THREE.Group();
  const {w, h} = e0;
  g.add(makeSlab(w, h, '#3a3f4b', 22));
  const title = textMesh(); const go = textMesh(); const late = textMesh();
  const track = new THREE.Mesh(rbox(w - 40, 14, 10, 6), solidMat('#24252c', 0.6)); track.position.set(0, 2, 12);
  const win = new THREE.Mesh(rbox(150, 16, 16, 7), glowMat(C.green, 0.6)); win.position.set(-w / 2 + 20 + 122 + 75, 2, 14);
  const marker = new THREE.Mesh(rbox(8, 36, 14, 3), glowMat('#ffffff', 0.6));
  const markerR = new THREE.Mesh(rbox(8, 36, 14, 3), glowMat(C.red, 0.9));
  g.add(title, go, late, track, win, marker, markerR);
  return {g, up: (e, t) => {
    const p = prog(t, e.s, 0.35);
    g.position.copy(S2W(e.x + w / 2, e.y + h / 2, 30));
    g.scale.setScalar(Math.max(0.0001, p));
    g.rotation.set(0.5 * (1 - p) - 0.14 + 0.03 * Math.sin(t), 0.05 * Math.sin(t * 0.7), 0);
    const a = setText(title, 'TIMING', 17, '#b8c0cc'); title.position.set(-w / 2 + 18 + a.w / 2, h / 2 - 18, 11.5);
    setText(go, 'GO WINDOW', 15, C.green); go.position.set(-w / 2 + 20 + 122 + 75, -24, 11.5);
    const mx = -w / 2 + 20 + mix(0, w - 40, e.m);
    const red = e.m > 0.5;
    marker.visible = !red; markerR.visible = red;
    for (const m of [marker, markerR]) m.position.set(mx, 2, 18);
    late.visible = t >= e.late;
    if (late.visible) { setText(late, 'TOO LATE', 18, C.red); late.position.set(Math.min(w / 2 - 60, mx), -26, 11.5); late.scale.multiplyScalar(Math.max(0.001, pop(t, e.late))); }
  }};
};

const buildArrow = (e0: El): Node => {
  const g = new THREE.Group();
  const n = e0.pts.length - 1;
  const segs: THREE.Mesh[] = [], joints: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(CYL, glowMat('#ffffff', 0.5)); segs.push(m); g.add(m); const j = new THREE.Mesh(SPH, glowMat('#ffffff', 0.5)); joints.push(j); g.add(j); }
  const head = new THREE.Mesh(new THREE.ConeGeometry(13, 30, 20), glowMat('#ffffff', 0.5));
  g.add(head);
  return {g, up: (e, t) => {
    const mat = glowMat(e.color, e.dim ? 0.35 : 0.6);
    const P = e.pts.map(([x, y]: [number, number]) => S2W(x, y, 10));
    let len = 0; const L: number[] = [];
    for (let i = 0; i < n; i++) { L.push(P[i].distanceTo(P[i + 1])); len += L[i]; }
    let rem = len * e.p;
    let tip = P[0];
    for (let i = 0; i < n; i++) {
      segs[i].material = mat; joints[i].material = mat;
      const k = clamp01(rem / L[i]);
      rem -= L[i];
      const b = P[i].clone().lerp(P[i + 1], k);
      placeCyl(segs[i], P[i], b, 3.2); segs[i].visible = k > 0;
      joints[i].position.copy(P[i]); joints[i].scale.setScalar(3.2); joints[i].visible = k > 0;
      if (k > 0) tip = b;
    }
    head.material = mat;
    head.visible = e.p > 0.85;
    const dir = P[n].clone().sub(P[n - 1]).normalize();
    head.position.copy(tip).addScaledVector(dir, 6);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    head.scale.setScalar(clamp01((e.p - 0.85) / 0.15));
  }};
};

const buildRipple = (): Node => {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 64), new THREE.MeshStandardMaterial({color: C.sky, emissive: C.sky, emissiveIntensity: 0.9, transparent: true}));
  g.add(m);
  return {g, up: (e) => {
    g.position.copy(S2W(e.x, e.y, 0));
    const r = 40 + 220 * e.q;
    m.scale.set(r, r, r * 3); m.rotation.x = 1.2;
    (m.material as THREE.MeshStandardMaterial).opacity = (1 - e.q) * 0.85;
  }};
};

const buildHook = (e0: El): Node => {
  const g = new THREE.Group();
  const card = makeSlab(180, 160, '#3a3f4b', 26);
  const lab = textMesh(); lab.position.set(0, -52, 13.5);
  const prop = new THREE.Group(); prop.position.set(0, 14, 30);
  const light = solidMat('#cbd5e1', 0.3, 0.4), mid = solidMat('#94a3b8', 0.4, 0.4);
  let spin: THREE.Group | null = null;
  if (e0.kind === 'board') {
    const b = new THREE.Mesh(SPH, light); b.scale.set(56, 15, 9);
    const st = new THREE.Mesh(rbox(100, 2.5, 3, 1), solidMat('#64748b')); st.position.z = 8.5;
    const fin = new THREE.Mesh(new THREE.ConeGeometry(6, 16, 12), mid); fin.position.set(38, -14, 0); fin.rotation.z = 0.5;
    const bg = new THREE.Group(); bg.add(b, st, fin); bg.rotation.z = -0.32; prop.add(bg);
  } else if (e0.kind === 'motor') {
    const body = new THREE.Mesh(rbox(22, 46, 22, 7), mid); body.position.y = 14;
    spin = new THREE.Group(); spin.position.y = -16;
    for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(SPH, light); bl.scale.set(6, 14, 3); bl.position.y = 13; const piv = new THREE.Group(); piv.rotation.z = (i * Math.PI * 2) / 3; piv.add(bl); spin.add(piv); }
    const hub = new THREE.Mesh(SPH, solidMat('#475569')); hub.scale.setScalar(6); spin.add(hub);
    prop.add(body, spin);
  } else {
    const shaft = new THREE.Mesh(CYL, light); shaft.scale.set(3.2, 70, 3.2); shaft.position.y = 8;
    const blade = new THREE.Mesh(rbox(24, 32, 6, 8), light); blade.position.y = -36;
    const pg = new THREE.Group(); pg.add(shaft, blade); pg.rotation.z = 0.7; prop.add(pg);
  }
  const strike = new THREE.Mesh(rbox(10, 1, 10, 3), glowMat(C.red, 0.8));
  const badge = new THREE.Group();
  const bd = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 10, 32), glowMat(C.red, 0.6)); bd.rotation.x = Math.PI / 2;
  const bx = xBars(0.45, '#ffffff'); bx.position.z = 6;
  badge.add(bd, bx); badge.position.set(80, 70, 22);
  g.add(card, lab, prop, strike, badge);
  return {g, up: (e, t) => {
    const p = pop(t, e.s);
    g.position.copy(S2W(e.x, e.y, 40 - 260 * e.fade));
    g.scale.setScalar(Math.max(0.0001, e.sc * p));
    g.rotation.set(0.1 * Math.sin(t * 1.1 + e.x), -0.25 * (1 - prog(t, e.s, 0.5)) + 0.12 * Math.sin(t * 0.7 + e.x * 0.01), 0);
    prop.rotation.y = 0.5 * Math.sin(t * 1.3 + e.x);
    if (spin) spin.rotation.z = t * 12;
    setText(lab, e.label, 18, C.dim);
    const sp = prog(t, e.strikeS, 0.18);
    const a = new THREE.Vector3(-70, -62, 34), b = new THREE.Vector3(70, 62, 34);
    placeCyl(strike as any, a, a.clone().lerp(b, sp), 1); strike.scale.x = 1; strike.scale.z = 1; strike.visible = sp > 0.01;
    badge.scale.setScalar(Math.max(0.0001, pop(t, e.strikeS + 0.07)));
  }};
};

const buildTitle = (): Node => {
  const g = new THREE.Group();
  const word = 'BODYSURFING';
  const size = 54, depth = 16;
  const letters: {m: THREE.Mesh; x: number}[] = [];
  let x = 0;
  const adv: number[] = [];
  for (const ch of word) { const geo = text3dGeo(ch, size, depth); const w = geo.boundingBox!.max.x - geo.boundingBox!.min.x; adv.push(w); }
  const gap = 6; const total = adv.reduce((a, b) => a + b, 0) + gap * (word.length - 1);
  x = -total / 2;
  const white = new THREE.MeshStandardMaterial({color: '#ffffff', emissive: '#1d3d6b', emissiveIntensity: 0.25, roughness: 0.25, metalness: 0.3});
  word.split('').forEach((ch, i) => { const m = new THREE.Mesh(text3dGeo(ch, size, depth), white); letters.push({m, x: x + adv[i] / 2}); x += adv[i] + gap; g.add(m); });
  const bar = new THREE.Mesh(rbox(420, 5, 5, 2), glowMat(C.sky, 1.0));
  const base = new THREE.Mesh(rbox(total + 60, 14, 120, 6), slabMat('#121318'));
  const tag = textMesh();
  g.add(bar, base, tag);
  return {g, up: (e, t) => {
    g.position.copy(S2W(360, e.y, 30));
    g.rotation.set(-0.12 + 0.04 * Math.sin(t * 0.8), 0.18 * Math.sin(t * 0.5) - 0.1, 0);
    letters.forEach((L, i) => {
      const p = pop(t, e.s + i * 0.025);
      L.m.position.set(L.x, (1 - p) * -40, 0);
      L.m.scale.setScalar(Math.max(0.0001, 0.6 * p + 0.4 * p));
      L.m.rotation.x = (1 - p) * 1.4;
    });
    const bp = prog(t, e.s + 0.25, 0.4);
    bar.scale.x = Math.max(0.001, bp); bar.position.set(0, -48, 0);
    base.position.set(0, -42, -40); base.scale.setScalar(Math.max(0.0001, prog(t, e.tagS, 0.4)));
    const tp = prog(t, e.tagS, 0.3);
    setText(tag, '// WAVE PHYSICS', 16, C.sky); tag.position.set(0, 58 - (1 - tp) * 10, 0); tag.visible = tp > 0.01;
  }};
};

const buildFix = (): Node => {
  const g = new THREE.Group();
  const cols = 9, rows = 9, sz = 56, gap = 10;
  const geo = rbox(sz, sz, 14, 8);
  const mat = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.4, metalness: 0.2, emissive: '#06240f', emissiveIntensity: 1});
  const inst = new THREE.InstancedMesh(geo, mat, cols * rows);
  const badge = new THREE.Group();
  const bslab = makeSlab(330, 90, C.green, 26, '#0f1a12');
  const txt = new THREE.Mesh(text3dGeo('THE FIX', 40, 12), glowMat(C.green, 0.55)); txt.position.set(28, 0, 18);
  const chk = checkTube(1.05, C.green); chk.position.set(-118, 0, 18);
  badge.add(bslab, txt, chk);
  g.add(inst, badge);
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  return {g, up: (e, t) => {
    const out = prog(t, e.e - 0.05, 0.18);
    const x0 = (720 - (cols * sz + (cols - 1) * gap)) / 2 + sz / 2, y0 = 300 + sz / 2;
    let n = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const d = Math.hypot(c - 4, r - 4);
      const p = pop(t, e.s + d * 0.03);
      const lit = Math.max(0, 1 - Math.abs(t - e.s - 0.25 - d * 0.05) / 0.18);
      const P = S2W(x0 + c * (sz + gap), y0 + r * (sz + gap), -40 + 50 * lit - 30 * out);
      dummy.position.copy(P);
      dummy.rotation.set(0.25 * (1 - p), 0, 0);
      dummy.scale.setScalar(Math.max(0.0001, p * (1 - out)));
      dummy.updateMatrix();
      inst.setMatrixAt(n, dummy.matrix);
      col.setRGB(0.08 + 0.25 * lit, 0.35 + 0.6 * lit, 0.16 + 0.3 * lit);
      inst.setColorAt(n, col);
      n++;
    }
    inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    const bp = pop(t, e.bs);
    badge.position.copy(S2W(360, 575, 120));
    badge.scale.setScalar(Math.max(0.0001, bp * (1 - out)));
    badge.rotation.set(0.08 * Math.sin(t * 1.4), 0.25 * Math.sin(t * 0.9) - 0.1, 0);
    setTubeDraw(chk, prog(t, e.bs + 0.1, 0.25));
  }};
};

const buildBig = (): Node => {
  const g = new THREE.Group();
  const num = new THREE.Mesh(text3dGeo('2', 150, 34), new THREE.MeshStandardMaterial({color: '#ffffff', emissive: '#1d4ed8', emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.35}));
  num.position.set(0, 40, 30);
  const base = makeSlab(250, 64, C.sky, 22);
  base.position.set(0, -86, 0);
  const sub = textMesh(); sub.position.set(0, -86, 11.5);
  const pips = [0, 1].map((i) => { const m = new THREE.Mesh(SPH, glowMat(C.sky, 0.9)); m.position.set(i ? 150 : -150, 40, 20); return m; });
  g.add(num, base, sub, ...pips);
  return {g, up: (e, t) => {
    const p = Math.max(0.88, pop(t, e.s)); // fully readable on the trigger frame, then settles
    g.position.copy(S2W(e.x, e.y, 60));
    g.scale.setScalar(p);
    g.rotation.set(0.1 * Math.sin(t * 1.2), 0.3 * Math.sin(t * 0.9) * (0.6 + 0.4 * prog(t, e.s, 0.6)), 0);
    num.rotation.y = 0.25 * Math.sin(t * 1.5);
    setText(sub, e.sub, 20, '#ffffff');
    pips[0].scale.setScalar(13 * Math.max(0.0001, pop(t, e.s)));
    pips[1].scale.setScalar(13 * Math.max(0.0001, pop(t, e.pip2 - 0.03)));
  }};
};

const buildGear = (e0: El): Node => {
  const g = new THREE.Group();
  const {w, h} = e0;
  g.add(makeSlab(w, h, '#3a3f4b', 24, '#17171b'));
  const bar = new THREE.Mesh(rbox(w - 4, 34, 26, 10), slabMat('#24242b')); bar.position.set(0, h / 2 - 19, 2);
  g.add(bar);
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => { const m = new THREE.Mesh(SPH, glowMat(c, 0.5)); m.scale.setScalar(6.5); m.position.set(-w / 2 + 22 + i * 20, h / 2 - 19, 16); g.add(m); });
  const ttl = textMesh(); ttl.position.set(0, h / 2 - 19, 15.5); g.add(ttl);
  const trackL = -w / 2 + 170, trackR = w / 2 - 110, tw = trackR - trackL;
  const rows = e0.rows.map((r: any, i: number) => {
    const y = h / 2 - 72 - i * 46;
    const nm = textMesh(); const tag = textMesh();
    const tr = new THREE.Mesh(rbox(tw, 14, 10, 6), solidMat('#26262c', 0.6)); tr.position.set(trackL + tw / 2, y, 13);
    const fill = new THREE.Mesh(rbox(tw, 14, 16, 7), glowMat(r.col, 0.75));
    g.add(nm, tag, tr, fill);
    return {nm, tag, tr, fill, y};
  });
  return {g, up: (e, t) => {
    const p = prog(t, e.s, 0.3);
    const out = prog(t, e.e - 0.1, 0.25);
    g.position.copy(S2W(e.x + w / 2, e.y + h / 2 + out * 20, 40));
    g.scale.setScalar(Math.max(0.0001, (0.85 + 0.15 * p) * (p > 0 ? 1 : 0) * (1 - out)));
    g.rotation.set(0.4 * (1 - p) - 0.12 + 0.03 * Math.sin(t), 0.12 * Math.sin(t * 0.6), 0);
    setText(ttl, 'gear.cfg', 14, C.dim);
    e.rows.forEach((r: any, i: number) => {
      const R = rows[i];
      const rp = prog(t, r.s - 0.05, 0.3), vp = prog(t, r.v - 0.1, 0.5);
      const a = setText(R.nm, r.name, 19, C.white); R.nm.position.set(-w / 2 + 20 + a.w / 2, R.y, 13);
      const b = setText(R.tag, r.tag, 18, r.col); R.tag.position.set(w / 2 - 18 - b.w / 2, R.y, 13);
      for (const m of [R.nm, R.tag, R.tr, R.fill]) m.visible = rp > 0.01;
      const f = Math.max(0.02, r.pct * vp);
      R.fill.scale.set(f, 1, 1); R.fill.position.set(trackL + (tw * f) / 2, R.y, 15);
      R.tag.scale.multiplyScalar(1 + 0.08 * Math.sin(Math.PI * clamp01((t - r.v) / 0.3)));
    });
  }};
};

const buildPlaque = (e0: El): Node => {
  const g = new THREE.Group();
  const {w, h} = e0;
  const body = new THREE.Mesh(rbox(w, h, 30, 14), solidMat('#f4efe4', 0.55, 0.05));
  const edge = new THREE.Mesh(rbox(w + 10, h + 10, 16, 16), solidMat('#8a6a3a', 0.35, 0.6)); edge.position.z = -8;
  const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(PLANE, new THREE.MeshStandardMaterial({map: tex, transparent: true, roughness: 0.7})); face.scale.set(w, h, 1); face.position.z = 15.5;
  g.add(edge, body, face);
  let last = '';
  return {g, up: (e, t) => {
    const p = prog(t, e.s, 0.45);
    const out = prog(t, e.e - 0.05, 0.3);
    const tau = t - e.s;
    g.position.copy(S2W(e.x, e.y + (1 - p) * 60 - out * 40, 30 - out * 200));
    g.scale.setScalar(Math.max(0.0001, (0.9 + 0.1 * p) * (p > 0 ? 1 : 0) * (1 - out * 0.4)));
    g.rotation.set(mix(0.45, 0.1, p) + 0.02 * Math.sin(tau), mix(-0.5, -0.12, p) + tau * 0.012, -0.02);
    const hl = prog(t, e.hl, 0.9), hl2 = prog(t, e.hl2, 0.4);
    const k = `${hl.toFixed(3)}|${hl2.toFixed(3)}|${fontsReady()}`;
    if (k !== last) {
      last = k;
      const c = cv.getContext('2d')!; c.setTransform(2, 0, 0, 2, 0, 0);
      c.clearRect(0, 0, w, h);
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.fillStyle = '#7a6f5a'; c.font = `700 14px ${MONO}`; c.fillText('HISTORY · HAWAIʻI', 30, 44);
      c.fillStyle = '#1b1b1b'; c.font = `800 40px ${SANS}`; c.fillText('Ancient Hawaiians', 30, 96);
      c.font = `600 30px ${SANS}`;
      const line = 'rode waves for centuries';
      const lw = c.measureText(line).width;
      c.fillStyle = 'rgba(255,214,10,0.85)'; c.fillRect(26, 116, (lw + 8) * hl, 40);
      c.fillStyle = '#2b2b2b'; c.fillText(line, 30, 146);
      c.fillStyle = '#d8cfbd'; c.fillRect(30, 186, w - 60, 1.5);
      c.font = `700 17px ${MONO}`;
      const a = 'heʻe umauma'; const aw = c.measureText(a).width;
      c.fillStyle = 'rgba(96,165,250,0.45)'; c.fillRect(28, 212, (aw + 4) * hl2, 26);
      c.fillStyle = '#4a4436'; c.fillText(a + ' = body surfing, “chest sliding”', 30, 231);
      tex.needsUpdate = true;
    }
  }};
};

const buildEnd = (e0: El): Node => {
  const g = new THREE.Group();
  const {w, h} = e0;
  const card = makeSlab(w, h, '#2f3a52', 34, '#0c1220');
  const logo = new THREE.Group();
  const lb = new THREE.Mesh(rbox(92, 88, 26, 30), new THREE.MeshStandardMaterial({color: '#FF6A13', emissive: '#7a2c00', emissiveIntensity: 0.35, roughness: 0.35}));
  logo.add(lb);
  for (const x of [-15, 11]) { const eye = new THREE.Mesh(rbox(7, 20, 6, 3), glowMat('#ffffff', 0.4)); eye.position.set(x, 4, 15); eye.rotation.z = 0.33; logo.add(eye); }
  logo.position.set(0, h / 2 - 90, 30);
  const head = textMesh(); head.position.set(0, h / 2 - 190, 18);
  const btn = new THREE.Mesh(rbox(250, 60, 18, 28), glowMat(C.blue, 0.55));
  const btnD = new THREE.Mesh(rbox(250, 60, 18, 28), slabMat('#1f1f24'));
  const btxt = textMesh();
  const cursor = new THREE.Mesh(SPH, new THREE.MeshStandardMaterial({color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.4, transparent: true, opacity: 0.9}));
  g.add(card, logo, head, btn, btnD, btxt, cursor);
  return {g, up: (e, t) => {
    const p = prog(t, e.s, 0.45);
    g.position.copy(S2W(e.x, e.y + (1 - p) * 500, 20));
    g.rotation.set(0.06 * Math.sin(t * 0.9) - 0.05, 0.16 * Math.sin(t * 0.6) + (1 - p) * 0.5, (1 - p) * 0.1);
    logo.rotation.y = 0.4 * Math.sin(t * 1.4);
    setText(head, 'Follow for more', 30, '#ffffff', 800, SANS);
    const tap = prog(t, e.tap, 0.12);
    const done = t > e.tap + 0.17;
    const press = done ? 1 - 0.3 * Math.sin(Math.PI * clamp01((t - e.tap - 0.17) / 0.2)) : 1 - 0.3 * tap;
    btn.visible = !done; btnD.visible = done;
    for (const b of [btn, btnD]) { b.position.set(0, -h / 2 + 90, 22 * press); b.scale.set(1, 1, press); }
    setText(btxt, done ? '✓ Following' : 'Follow', 24, done ? '#9AE6B4' : '#ffffff', 800, SANS);
    btxt.position.set(0, -h / 2 + 90, 22 * press + 10);
    const cp = prog(t, e.tap - 0.4, 0.3);
    cursor.visible = cp > 0.01 && t < e.tap + 0.9;
    cursor.position.set(30 + (1 - tap) * 70, -h / 2 + 80 - (1 - tap) * 60, 60);
    cursor.scale.setScalar(16 * (1 - 0.25 * tap) * cp);
  }};
};

const BUILD: Record<string, (e: El) => Node> = {
  callout: buildCallout, slab: buildSlab, mark: buildMark, bars: buildBars, timing: buildTiming, arrow: buildArrow,
  ripple: buildRipple, hook: buildHook, title: buildTitle, fix: buildFix, big: buildBig, gear: buildGear, plaque: buildPlaque, end: buildEnd,
};

/* ---------------- scene ---------------- */
let ROOT: THREE.Group | null = null;
const NODES = new Map<string, Node>();
const ensureRoot = (scene: THREE.Scene) => {
  if (ROOT && ROOT.parent === scene) return ROOT;
  ROOT = new THREE.Group();
  const amb = new THREE.AmbientLight('#b9c8ff', 0.45);
  const key = new THREE.DirectionalLight('#ffffff', 2.3); key.position.set(-0.6, 1.0, 1.1);
  const rimL = new THREE.DirectionalLight('#3B82F6', 2.4); rimL.position.set(1.4, 0.35, -0.5);
  const rimR = new THREE.DirectionalLight('#60A5FA', 1.4); rimR.position.set(-1.4, 0.2, -0.4);
  const under = new THREE.DirectionalLight('#FF8A3D', 0.7); under.position.set(0.2, -1.0, 0.45);
  const fill = new THREE.DirectionalLight('#9db4ff', 0.5); fill.position.set(0.8, -0.2, 1);
  scene.add(amb, key, rimL, rimR, under, fill, ROOT);
  scene.fog = new THREE.Fog('#0b1220', D + 60, D + 1500);
  return ROOT;
};

const HudRig: React.FC<{t: number}> = ({t}) => {
  const {gl, scene, camera} = useThree();
  useLayoutEffect(() => {
    CAM = camera as THREE.PerspectiveCamera;
    hudCam(CAM, t);
    const root = ensureRoot(scene);
    const els = elementsAt(t);
    const seen = new Set<string>();
    for (const e of els) {
      let n = NODES.get(e.key);
      if (!n) { n = BUILD[e.k](e); NODES.set(e.key, n); root.add(n.g); }
      n.g.visible = true;
      n.up(e, t);
      seen.add(e.key);
    }
    NODES.forEach((n, k) => { if (!seen.has(k)) n.g.visible = false; });
    gl.setClearColor(0x000000, 0);
    gl.render(scene, camera);
  });
  return null;
};

export const Hud: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  return (
    <ThreeCanvas width={720} height={1280} frameloop="never" gl={{antialias: true, preserveDrawingBuffer: true, alpha: true}} camera={{fov: FOV, near: 60, far: 9000, position: [0, 0, D]}} style={{position: 'absolute', left: 0, top: 0}}>
      <HudRig t={t} />
    </ThreeCanvas>
  );
};
