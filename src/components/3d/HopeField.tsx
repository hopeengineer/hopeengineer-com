'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { buildLayout, N, type Layout } from './hope-layouts';
import { hopeScene } from '@/lib/hope-scene';

// Shared by the lights and the lines, so a line always ends exactly on its lights.
// Each light blends between its five pictures by uState; the subject pictures (1 to 4) sit to the side of the copy.
const VERT_COMMON = /* glsl */ `
attribute vec3 p0; attribute vec3 p1; attribute vec3 p2; attribute vec3 p3; attribute vec3 p4;
attribute vec4 aAlphaA; attribute vec4 aSizeA; attribute vec4 aHueA; // pictures 0 to 3
attribute vec4 aB; // picture 4's alpha, size and colour, then this light's random seed (packed: GPUs allow few attributes)
#define aAlphaB aB.x
#define aSizeB aB.y
#define aHueB aB.z
#define aSeed aB.w
attribute vec3 aParT; attribute vec3 aParH;
attribute vec4 aX; // tree grow time; home draw time, or window light order + 2; bench draw time; table draw time (<0 none)
uniform float uState; uniform float uTime; uniform float uTurn; uniform float uAspect;
uniform float uDraw1; uniform float uDraw2; uniform float uGrow; uniform float uDraw; uniform float uLit;
uniform vec3 uSub; // subject x offset, y offset, scale
uniform vec2 uPtr;
vec4 wA; float wB; // how much of each picture
vec4 fA; float fB; // how visible this light is in each picture: drawn, grown, lit
float W(float s) { return clamp(1.0 - abs(uState - s), 0.0, 1.0); }
void weights() { wA = vec4(W(0.0) + W(5.0), W(1.0), W(2.0), W(3.0)); wB = W(4.0); }
float pick(vec4 a, float b) { return dot(wA, a) + wB * b; }
float pickSeen(vec4 a, float b) { return dot(wA, a * fA) + wB * b * fB; }
vec4 place() {
  // Pictures 1 and 2: each light is dotted in, in drawing order, as the pen reaches it
  float d1 = aX.z < 0.0 ? 1.0 : smoothstep(aX.z, aX.z + 0.03, uDraw1);
  float d2 = aX.w < 0.0 ? 1.0 : smoothstep(aX.w, aX.w + 0.03, uDraw2);
  // Picture 3: each light grows out of the one before it on its branch, as the first sketch drew it
  float g = clamp((uGrow - aX.x) / 0.05, 0.0, 1.0);
  vec3 s3 = mix(aParT, p3, g);
  // The tree, and only the tree, sways gently in space
  s3.xz = mat2(cos(uTurn), sin(uTurn), -sin(uTurn), cos(uTurn)) * s3.xz;
  // Picture 4: the house and the two figures are drawn stroke by stroke, then the windows light one by one
  float win = step(1.5, aX.y);
  float d = (aX.y < 0.0 || win > 0.5) ? 1.0 : clamp((uDraw - aX.y) / 0.04, 0.0, 1.0);
  vec3 s4 = mix(aParH, p4, d);
  float lit = win > 0.5 ? mix(0.06, 1.0, smoothstep(aX.y - 2.0, aX.y - 1.98, uLit)) : 1.0;
  fA = vec4(1.0, d1, d2, g);
  fB = d * lit;

  float sw = wA.y + wA.z + wA.w + wB;
  vec3 s = p1 * wA.y + p2 * wA.z + s3 * wA.w + s4 * wB;
  s = s * uSub.z + vec3(uSub.x, uSub.y, 0.0) * sw;
  vec3 p = p0 * wA.x + s;
  // Drawn pictures hold still; only the resting field and the tree drift
  float drift = (0.025 + 0.32 * wA.x) * (1.0 - 0.9 * (wA.y + wA.z + wB));
  p += vec3(sin(uTime * 0.13 + aSeed * 6.283), cos(uTime * 0.11 + aSeed * 9.17), sin(uTime * 0.07 + aSeed * 3.71)) * drift;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 c = projectionMatrix * mv;
  vec2 q = c.xy / c.w - uPtr;
  q.x *= uAspect;
  // The pointer parts the lights a little, like a hand through still water
  mv.xy += normalize(q + 1e-5) * (0.5 * wA.x + 0.15) * exp(-dot(q, q) * 6.0);
  return mv;
}
`;

const FRAG_COMMON = /* glsl */ `
uniform vec3 uAmber; uniform vec3 uAsh; uniform vec3 uGreen;
vec3 hueColor(float h) { return h < 1.0 ? mix(uAmber, uAsh, h) : mix(uAsh, uGreen, h - 1.0); }
`;

const POINTS_VERT = /* glsl */ `
${VERT_COMMON}
uniform float uPx;
varying float vAlpha; varying float vHue;
void main() {
  weights();
  vec4 mv = place();
  gl_Position = projectionMatrix * mv;
  float twinkle = 0.82 + 0.18 * sin(uTime * 1.3 + aSeed * 50.0);
  float sz = pick(aSizeA, aSizeB) * uPx * pow(12.0 / max(-mv.z, 0.5), 0.75);
  // The lone light in chapter 1 breathes slowly
  sz *= 1.0 + 0.16 * sin(uTime * 1.2) * wA.y * step(20.0, aSizeA.y);
  vAlpha = pickSeen(aAlphaA, aAlphaB) * twinkle * clamp(sz / (1.5 * uPx), 0.0, 1.0);
  vHue = pick(aHueA, aHueB);
  gl_PointSize = max(sz, 1.5 * uPx);
}
`;

const POINTS_FRAG = /* glsl */ `
${FRAG_COMMON}
varying float vAlpha; varying float vHue;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  // A soft halo with a small hot core: big lights bloom, small ones stay pin-sharp
  float halo = exp(-d * d * 14.0) * (1.0 - smoothstep(0.38, 0.5, d));
  float core = exp(-d * d * 90.0);
  vec3 col = mix(hueColor(vHue), vec3(1.0, 0.97, 0.92), core * 0.6);
  gl_FragColor = vec4(col, vAlpha * (halo * 0.7 + core * 0.6));
  #include <colorspace_fragment>
}
`;

const LINES_VERT = /* glsl */ `
${VERT_COMMON}
uniform vec4 uSetA; uniform float uSetB; uniform float uLine;
varying float vAlpha; varying float vHue;
void main() {
  weights();
  vec4 mv = place();
  gl_Position = projectionMatrix * mv;
  // Lines only show once their picture has nearly formed, never while the lights are still travelling
  vAlpha = pickSeen(aAlphaA, aAlphaB) * smoothstep(0.8, 1.0, dot(wA, uSetA) + wB * uSetB) * uLine;
  vHue = pick(aHueA, aHueB);
}
`;

const LINES_FRAG = /* glsl */ `
${FRAG_COMMON}
varying float vAlpha; varying float vHue;
void main() {
  if (vAlpha < 0.002) discard;
  gl_FragColor = vec4(hueColor(vHue), vAlpha);
  #include <colorspace_fragment>
}
`;

// Which picture each line set belongs to, and how bright its lines are
const LINE_SETS = [
  { a: [1, 0, 0, 0], b: 0, line: 0.14 }, // rest
  { a: [0, 1, 0, 0], b: 0, line: 0.6 }, // bench
  { a: [0, 0, 1, 0], b: 0, line: 0.6 }, // table
  { a: [0, 0, 0, 1], b: 0, line: 0.55 }, // tree
  { a: [0, 0, 0, 0], b: 1, line: 0.6 }, // home
];

// Copies the attributes of the listed lights (one vertex per entry) into a geometry
function geometryFor(L: Layout, index: number[] | null) {
  const count = index ? index.length : N;
  const idx = (k: number) => (index ? index[k] : k);
  const g = new THREE.BufferGeometry();
  const vec = (src: Float32Array, width: number, name: string) => {
    const a = new Float32Array(count * width);
    for (let k = 0; k < count; k++) a.set(src.subarray(idx(k) * width, idx(k) * width + width), k * width);
    g.setAttribute(name, new THREE.BufferAttribute(a, width));
  };
  for (let s = 0; s < 5; s++) vec(L.pos[s], 3, `p${s}`);
  g.setAttribute('position', g.getAttribute('p0'));
  // Pictures 0 to 3 of alpha, size and colour as vec4s; picture 4 of each, plus the seed, packed into one vec4
  const packed = (src: Float32Array[], name: string) => {
    const a = new Float32Array(count * 4);
    for (let k = 0; k < count; k++) {
      const i = idx(k);
      for (let s = 0; s < 4; s++) a[k * 4 + s] = src[s][i];
    }
    g.setAttribute(name, new THREE.BufferAttribute(a, 4));
  };
  packed(L.alpha, 'aAlphaA');
  packed(L.size, 'aSizeA');
  packed(L.hue, 'aHueA');
  const b = new Float32Array(count * 4);
  for (let k = 0; k < count; k++) {
    const i = idx(k);
    b[k * 4] = L.alpha[4][i];
    b[k * 4 + 1] = L.size[4][i];
    b[k * 4 + 2] = L.hue[4][i];
    b[k * 4 + 3] = L.seed[i];
  }
  g.setAttribute('aB', new THREE.BufferAttribute(b, 4));
  vec(L.parT, 3, 'aParT');
  vec(L.parH, 3, 'aParH');
  vec(L.extra, 4, 'aX');
  return g;
}

export function HopeField() {
  const { size, camera, gl } = useThree();

  const reduceMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const shared = useMemo(
    () => ({
      uState: { value: 0 },
      uTime: { value: 20 },
      uTurn: { value: 0 },
      uAspect: { value: 1 },
      uDraw1: { value: 0 },
      uDraw2: { value: 0 },
      uGrow: { value: 0 },
      uDraw: { value: 0 },
      uLit: { value: 0 },
      uSub: { value: new THREE.Vector3(0, 0, 1) },
      uPtr: { value: new THREE.Vector2(0, 0) },
      uPx: { value: 1 },
      uAmber: { value: new THREE.Color('#ffae4a') },
      uAsh: { value: new THREE.Color('#9aa3b5') },
      uGreen: { value: new THREE.Color('#4fe0a8') },
    }),
    []
  );

  const { points, lines, extent } = useMemo(() => {
    const L = buildLayout();
    const common = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
    const pointsObj = new THREE.Points(
      geometryFor(L, null),
      new THREE.ShaderMaterial({ ...common, uniforms: shared, vertexShader: POINTS_VERT, fragmentShader: POINTS_FRAG })
    );
    pointsObj.frustumCulled = false;
    pointsObj.renderOrder = 2;
    const lineObjs = L.links.map((pairs, i) => {
      const set = LINE_SETS[i];
      const obj = new THREE.LineSegments(
        geometryFor(L, pairs),
        new THREE.ShaderMaterial({
          ...common,
          uniforms: {
            ...shared,
            uSetA: { value: new THREE.Vector4(...(set.a as [number, number, number, number])) },
            uSetB: { value: set.b },
            uLine: { value: set.line },
          },
          vertexShader: LINES_VERT,
          fragmentShader: LINES_FRAG,
        })
      );
      obj.frustumCulled = false;
      obj.renderOrder = 1;
      return obj;
    });
    return { points: pointsObj, lines: lineObjs, extent: L.extent };
  }, [shared]);

  useEffect(
    () => () => {
      for (const o of [points, ...lines]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    },
    [points, lines]
  );

  // The canvas never takes pointer events (the page sits on top), so follow the pointer on the window
  const ptrTarget = useMemo(() => new THREE.Vector2(0, 0), []);
  useEffect(() => {
    const onMove = (e: PointerEvent) => ptrTarget.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [ptrTarget]);

  // How far each picture has been drawn: the bench, the table, the tree's growth, the house and its windows. Each runs
  // on its own clock once its chapter is reached, the way the first sketch drew itself, and starts again whenever you
  // scroll back before it. They are quick, so a picture is whole while you are still reading its chapter.
  const draw = useRef({ d1: 0, d2: 0, grow: 0, draw: 0, lit: 0 });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const aspect = size.width / Math.max(size.height, 1);
    // Same rule as the `wide:` screen in tailwind.config.ts, so the picture and the copy always agree on the layout
    const wide = size.width >= 1024 && aspect >= 1.4;
    const halfW = 12 * Math.tan((25 * Math.PI) / 180) * aspect;
    const subX = halfW * 0.45;
    const subScale = Math.min(1, (halfW * 0.95 - subX) / extent);

    // Reduced motion: each picture appears in place instead of the lights travelling between them
    const st = reduceMotion
      ? hopeScene.target
      : shared.uState.value + (hopeScene.target - shared.uState.value) * (1 - Math.exp(-dt * 3.5));
    shared.uState.value = st;
    if (!reduceMotion) shared.uTime.value += dt;
    shared.uTurn.value = Math.sin(shared.uTime.value * 0.12) * 0.4;

    const d = draw.current;
    const run = (v: number, from: number, secs: number, end = 1.05) =>
      st < from ? 0 : reduceMotion ? end : Math.min(end, v + dt / secs);
    d.d1 = run(d.d1, 0.5, 1.8);
    d.d2 = run(d.d2, 1.5, 2.0);
    d.grow = run(d.grow, 2.5, 2.6, 1.1);
    d.draw = run(d.draw, 3.5, 2.0);
    d.lit = st < 3.5 ? 0 : d.draw > 0.6 ? run(d.lit, 3.5, 2.6, 1) : 0;
    shared.uDraw1.value = d.d1;
    shared.uDraw2.value = d.d2;
    shared.uGrow.value = d.grow;
    shared.uDraw.value = d.draw;
    shared.uLit.value = d.lit;
    // The mission's counter shows how many of the thousand lights are on in the house
    hopeScene.lit = Math.min(1, 0.391 * Math.min(1, d.draw) + 0.609 * d.lit);

    shared.uAspect.value = aspect;
    shared.uPx.value = gl.getPixelRatio();
    // Wide screens: the subject stands right of the copy. Tall screens: above it, smaller.
    shared.uSub.value.set(wide ? subX : 0, wide ? 0 : 1.6, wide ? subScale : 0.6);
    // Reduced motion: the camera and the lights stay still under the pointer
    if (!reduceMotion) shared.uPtr.value.lerp(ptrTarget, 0.05);

    const z = wide ? 12 : 12 * Math.max(1, 0.6 / aspect);
    camera.position.x += (shared.uPtr.value.x * 0.45 - camera.position.x) * 0.05;
    camera.position.y += (shared.uPtr.value.y * 0.3 - camera.position.y) * 0.05;
    camera.position.z = z;
    camera.lookAt(0, 0, 0);
  });

  return (
    <group>
      {lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      <primitive object={points} />
    </group>
  );
}
