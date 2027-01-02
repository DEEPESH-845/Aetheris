"use client";

/** What the landing page's two three.js scenes share. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { Palette } from "./story/screen-texture";

/** Design tokens are OKLCH; a 1px canvas is the one parser every browser shares with CSS. */
export function readPalette(): Palette {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const css = getComputedStyle(document.documentElement);
  const read = (token: string) => {
    const value = css.getPropertyValue(token).trim();
    // An empty value would leave the canvas black, and the scene unlit, without a word.
    if (!value) throw new Error(`Missing design token ${token}`);
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  };
  return {
    bg: read("--color-bg"),
    surface: read("--color-surface"),
    ink: read("--color-ink"),
    muted: read("--color-ink-muted"),
    danger: read("--color-danger"),
    accent: read("--color-accent"),
  };
}

/** A flat ribbon along floor points. `along` is the distance in metres, `across` runs -1..1. */
function ribbon(points: [x: number, z: number][], width: number, y: number) {
  const position: number[] = [];
  const along: number[] = [];
  const across: number[] = [];
  const index: number[] = [];
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const length = Math.hypot(bx - ax, bz - az);
    const nx = (-(bz - az) / length) * (width / 2);
    const nz = ((bx - ax) / length) * (width / 2);
    const base = position.length / 3;
    for (const [x, z, d] of [[ax, az, distance], [bx, bz, distance + length]]) {
      for (const side of [-1, 1]) {
        position.push(x + nx * side, y, z + nz * side);
        along.push(d);
        across.push(side);
      }
    }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    distance += length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
  geometry.setAttribute("across", new THREE.Float32BufferAttribute(across, 1));
  geometry.setIndex(index);
  return { geometry, length: distance };
}

const SIGNAL_VERTEX = /* glsl */ `
  attribute float along;
  attribute float across;
  varying float vAlong;
  varying float vAcross;
  void main() {
    vAlong = along;
    vAcross = across;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const SIGNAL_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float head;
  uniform float soft;
  varying float vAlong;
  varying float vAcross;
  void main() {
    float behind = head - vAlong;
    if (behind < 0.0) discard;
    float tip = exp(-behind * 2.2);
    float falloff = mix(1.0, pow(max(1.0 - abs(vAcross), 0.0), 2.5), soft);
    float alpha = mix(0.8 + 0.2 * tip, (0.1 + 0.4 * tip) * smoothstep(0.0, 0.3, behind), soft);
    gl_FragColor = vec4(color, alpha * falloff);
    #include <colorspace_fragment>
  }`;

interface SignalProps {
  points: [x: number, z: number][];
  color: string;
  /** Height of the line itself, below the floor's surface. */
  y: number;
  /** How far along it has come, 0..1. Read on every frame. */
  progress: () => number;
}

/** Something travelling through a channel in the floor, with its light on the tiles above. */
export function Signal({ points, color, y, progress }: SignalProps) {
  const coreMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const signal = useMemo(() => {
    const core = ribbon(points, 0.045, y);
    const spill = ribbon(points, 0.9, 0.012);
    const head = { value: 0 };
    const make = (soft: number) =>
      new THREE.ShaderMaterial({
        vertexShader: SIGNAL_VERTEX,
        fragmentShader: SIGNAL_FRAGMENT,
        uniforms: { color: { value: new THREE.Color(color) }, head, soft: { value: soft } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    return { core, spill, coreMaterial: make(0), spillMaterial: make(1) };
  }, [points, color, y]);

  useEffect(
    () => () => {
      signal.core.geometry.dispose();
      signal.spill.geometry.dispose();
      signal.coreMaterial.dispose();
      signal.spillMaterial.dispose();
    },
    [signal],
  );

  useFrame(() => {
    // Both materials share this uniform object.
    coreMesh.current!.material.uniforms.head.value = progress() * signal.core.length;
  });

  return (
    <>
      <mesh ref={coreMesh} geometry={signal.core.geometry} material={signal.coreMaterial} />
      <mesh geometry={signal.spill.geometry} material={signal.spillMaterial} />
    </>
  );
}

export interface Label {
  id: string;
  title: string;
  detail: string;
  at: [x: number, y: number, z: number];
}

/** Names for the objects under them. Each sits centred just above its point. */
export function Labels<T extends Label>({ labels, opacity }: { labels: T[]; opacity: (label: T) => number }) {
  const nodes = useRef<(HTMLDivElement | null)[]>([]);
  useFrame(() => {
    labels.forEach((label, i) => {
      const node = nodes.current[i];
      if (node) node.style.opacity = opacity(label).toFixed(3);
    });
  });
  return labels.map((label, i) => (
    <Html key={label.id} position={label.at} zIndexRange={[0, 0]} style={{ pointerEvents: "none" }}>
      <div
        ref={(node) => {
          nodes.current[i] = node;
        }}
        style={{ opacity: 0 }}
        className="w-max -translate-x-1/2 -translate-y-full rounded-control border bg-bg/85 px-2.5 py-1.5 font-mono text-xs text-ink-muted"
      >
        <div className="text-ink">{label.title}</div>
        {label.detail}
      </div>
    </Html>
  ));
}

/** Hands `invalidate` to the page's timelines, and reports the first frame with everything loaded. */
export function Ready({ connect, onReady }: { connect: (invalidate: () => void) => void; onReady: () => void }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    connect(invalidate);
    invalidate();
    onReady();
    return () => connect(() => {});
  }, [connect, invalidate, onReady]);
  return null;
}
