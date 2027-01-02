"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import doorDay from "../assets/door-door-day.webp";
import doorLamp from "../assets/door-door-lamp.webp";
import farDay from "../assets/door-far-day.webp";
import farLamp from "../assets/door-far-lamp.webp";
import insideDay from "../assets/door-inside-day.webp";
import insideLamp from "../assets/door-inside-lamp.webp";
import nearDay from "../assets/door-near-day.webp";
import nearLamp from "../assets/door-near-lamp.webp";
import { Labels, readPalette, Ready, Signal } from "../scene-parts";
import type { Vec3 } from "../story/path";
import type { Palette } from "../story/screen-texture";
import doorway from "./doorway.json";
import { dimAt, eventsAt, flightAt, introAt, ROUTE, spillAt } from "./door-path";
import { doorState } from "./door-state";

const MODEL = new URL("../assets/doorway.glb", import.meta.url).href;
const MESHES = ["near", "far", "inside", "door"] as const;
const TEXTURES = [nearDay, nearLamp, farDay, farLamp, insideDay, insideLamp, doorDay, doorLamp].map((t) => t.src);
const DECOY = doorway.doors.indexOf(0);

const now = () => eventsAt(introAt(doorState.intro, doorState.scroll));

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D day;
  uniform sampler2D lamp;
  uniform vec3 spill; // one weight per baked door position
  uniform vec3 amber;
  uniform vec3 background;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vec3 baked = texture2D(lamp, vUv).rgb;
    float l = dot(baked * baked, spill) * 2.0;
    l /= 1.0 + 0.3 * l;
    vec3 room = texture2D(day, vUv).rgb * 0.5;
    // The wall and the floor have no edge: they run out of light.
    float away = max(smoothstep(2.6, 5.8, vWorld.y), smoothstep(3.0, 10.5, length(vec2(vWorld.x * 0.8, max(vWorld.z - 1.0, 0.0)))));
    gl_FragColor = vec4(mix(room, background, away) + amber * l, 1.0);
    #include <colorspace_fragment>
  }`;

function Wall({ palette }: { palette: Palette }) {
  const { scene } = useGLTF(MODEL, false, false);
  const textures = useLoader(THREE.TextureLoader, TEXTURES);
  const hinge = useRef<THREE.Group>(null);

  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const spill = { value: new THREE.Vector3() };
    const shared = {
      spill,
      // Lamplight is a deeper amber than the token, which is the colour of the lamp itself.
      amber: { value: new THREE.Color(palette.accent).multiply(new THREE.Color(1.06, 0.82, 0.62)) },
      background: { value: new THREE.Color(palette.bg) },
    };
    const meshes = MESHES.map((name, i) => {
      const source = scene.getObjectByName(name) as THREE.Mesh;
      const [day, lamp] = [textures[i * 2], textures[i * 2 + 1]].map((t) => {
        const map = t.clone();
        map.flipY = false;
        map.anisotropy = 8;
        return map;
      });
      day.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { ...shared, day: { value: day }, lamp: { value: lamp } },
      });
      const matrix = source.matrixWorld.clone();
      // The door turns about its hinge, so it is drawn relative to it.
      if (name === "door") matrix.premultiply(new THREE.Matrix4().makeTranslation(...(doorway.hinge.map((v) => -v) as Vec3)));
      return { name, geometry: source.geometry, matrix, material };
    });
    return { spill, meshes };
  }, [scene, textures, palette]);

  useEffect(
    () => () =>
      parts.meshes.forEach(({ material }) => {
        material.uniforms.day.value.dispose();
        material.uniforms.lamp.value.dispose();
        material.dispose();
      }),
    [parts],
  );

  useFrame(() => {
    const { angle } = now();
    parts.spill.value.set(...spillAt(angle)).multiplyScalar(dimAt(doorState.scroll));
    hinge.current!.rotation.y = THREE.MathUtils.degToRad(angle);
  });

  const mesh = (m: (typeof parts.meshes)[number]) => (
    <mesh key={m.name} geometry={m.geometry} material={m.material} matrix={m.matrix} matrixAutoUpdate={false} />
  );
  return (
    <>
      {parts.meshes.filter((m) => m.name !== "door").map(mesh)}
      <group ref={hinge} position={doorway.hinge as Vec3}>
        {parts.meshes.filter((m) => m.name === "door").map(mesh)}
      </group>
    </>
  );
}

/** One light on each door's reader, and the status lights on the servers behind the decoy's door. */
function Lights({ palette }: { palette: Palette }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const colors = useMemo(
    () => ({
      idle: new THREE.Color(palette.muted).multiplyScalar(0.45),
      amber: new THREE.Color(palette.accent),
      danger: new THREE.Color(palette.danger),
      now: new THREE.Color(),
    }),
    [palette],
  );
  const places = useMemo(() => [...doorway.readers, ...doorway.leds], []);

  useEffect(() => {
    const mesh = ref.current!;
    const m = new THREE.Matrix4();
    places.forEach(([x, y, z], i) => {
      mesh.setMatrixAt(i, m.makeTranslation(x, y, z));
      mesh.setColorAt(i, colors.amber);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [places, colors]);

  useFrame(() => {
    const mesh = ref.current!;
    const { refused, unlocked } = now();
    refused.forEach((level, i) => {
      colors.now.lerpColors(colors.idle, colors.danger, level);
      if (i === DECOY) colors.now.lerp(colors.amber, unlocked);
      mesh.setColorAt(i, colors.now);
    });
    mesh.instanceColor!.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, places.length]}>
      <boxGeometry args={[0.07, 0.02, 0.01]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

const WIDE_ASPECT = 1.6;

/** Flies with the scroll, leans with the pointer, and keeps the door clear of the copy. */
function Camera() {
  const size = useThree((s) => s.size);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => doorState.invalidate(), [size]);

  useFrame((state) => {
    const camera = state.camera as THREE.PerspectiveCamera;
    const { scroll, leanX, leanY } = doorState;
    const { position, target } = flightAt(scroll);
    // A phone on its side has no room below the copy either.
    const beside = size.width >= 1024 || size.width > size.height * 1.2;
    const fov = beside ? doorway.fov : size.width >= 640 ? 46 : 52;
    const fit = beside ? Math.max(1, WIDE_ASPECT / (size.width / size.height)) : 1;
    // The door starts right of the copy, or below it, and is centred by the time the camera is through.
    const aside = Math.max(0, 1 - scroll / 0.55) ** 2;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * fit));
    camera.setViewOffset(
      size.width,
      size.height,
      beside ? -size.width * 0.2 * aside : 0,
      beside ? 0 : -size.height * 0.17 * aside,
      size.width,
      size.height,
    );
    const lean = 1 - Math.min(1, scroll / 0.4);
    camera.position.set(position[0] + leanX * lean, position[1] + leanY * lean, position[2]);
    camera.lookAt(look.set(...target));
  }, -1);

  return null;
}

const LABELS = [
  { id: "decoy", title: "web-01", detail: "left open on purpose", at: [0, doorway.opening[1] + 0.2, 0.06] as Vec3 },
];
const labelOpacity = () => now().label * (1 - Math.min(1, doorState.scroll / 0.12));
const line = () => now().line;

const connect = (invalidate: () => void) => {
  doorState.invalidate = invalidate;
};

export default function DoorCanvas({ onReady }: { onReady: () => void }) {
  const palette = useMemo(() => readPalette(), []);
  return (
    <Canvas
      flat
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: doorway.fov, near: 0.1, far: 40 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[palette.bg]} />
      <Suspense fallback={null}>
        <Camera />
        <Wall palette={palette} />
        <Lights palette={palette} />
        <Signal points={ROUTE} color={palette.danger} y={-0.012} progress={line} />
        <Labels labels={LABELS} opacity={labelOpacity} />
        <Ready connect={connect} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
