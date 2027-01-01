"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import floorDay from "../assets/floor.webp";
import floorLights from "../assets/floor-lights.webp";
import nearDay from "../assets/near.webp";
import nearLights from "../assets/near-lights.webp";
import racksDay from "../assets/racks.webp";
import racksLights from "../assets/racks-lights.webp";
import { Labels, readPalette, Ready, Signal } from "../scene-parts";
import room from "./room.json";
import { LABELS, labelOpacity, levelsAt, viewAt, type Vec3 } from "./path";
import { createScreen, type Palette } from "./screen-texture";
import { storyState } from "./story-state";

const MODEL = new URL("../assets/server-room.glb", import.meta.url).href;
const MESHES = ["floor", "near", "racks"] as const;
const TEXTURES = [floorDay, floorLights, nearDay, nearLights, racksDay, racksLights].map((t) => t.src);
const DECOY = room.racks.length - 1;
const DECOY_X = room.racks[DECOY];

/** Baked daylight plus three baked lamps the page can turn up and down. */
const ROOM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const ROOM_FRAGMENT = /* glsl */ `
  uniform sampler2D day;
  uniform sampler2D lights;
  uniform vec4 lamps; // decoy, container, screen, backstage
  uniform vec3 amber;
  uniform vec3 white;
  uniform vec3 background;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    // The timber behind the false front stays out of sight until the camera goes round.
    if (lamps.w < 0.5 && vWorld.y > 0.015 && vWorld.x > 0.75 && vWorld.z < -0.12) discard;
    vec3 l = texture2D(lights, vUv).rgb;
    l = l * l * lamps.xyz;
    l.r /= 1.0 + 2.5 * l.r;
    vec3 c = texture2D(day, vUv).rgb * 1.12 + amber * (l.r + l.g) + white * l.b;
    // The floor has no edge: it runs out of light.
    float edge = length((vWorld.xz - vec2(-0.6, 1.0)) / vec2(7.0, 5.6));
    c = mix(c, background, smoothstep(0.55, 1.0, edge));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

function Room({ palette }: { palette: Palette }) {
  const { scene } = useGLTF(MODEL, false, false);
  const textures = useLoader(THREE.TextureLoader, TEXTURES);

  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const lamps = { value: new THREE.Vector4() };
    const shared = {
      lamps,
      amber: { value: new THREE.Color(palette.accent) },
      white: { value: new THREE.Color(palette.ink) },
      background: { value: new THREE.Color(palette.bg) },
    };
    const meshes = MESHES.map((name, i) => {
      const source = scene.getObjectByName(name) as THREE.Mesh;
      const [day, lights] = [textures[i * 2], textures[i * 2 + 1]].map((t) => {
        const map = t.clone();
        map.flipY = false;
        map.anisotropy = 8;
        return map;
      });
      day.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.ShaderMaterial({
        vertexShader: ROOM_VERTEX,
        fragmentShader: ROOM_FRAGMENT,
        uniforms: { ...shared, day: { value: day }, lights: { value: lights } },
      });
      return { name, geometry: source.geometry, matrix: source.matrixWorld.clone(), material };
    });
    return { lamps, meshes };
  }, [scene, textures, palette]);

  useEffect(
    () => () =>
      parts.meshes.forEach(({ material }) => {
        material.uniforms.day.value.dispose();
        material.uniforms.lights.value.dispose();
        material.dispose();
      }),
    [parts],
  );

  useFrame(() => {
    const l = levelsAt(storyState.progress);
    parts.lamps.value.set(l.decoy * (1 - 0.7 * l.refused), l.container, l.screen, l.backstage);
  });

  return parts.meshes.map((m) => (
    <mesh key={m.name} geometry={m.geometry} material={m.material} matrix={m.matrix} matrixAutoUpdate={false} />
  ));
}

/** Status lights: grey on real servers, amber on the decoy, red as it refuses a password. */
function StatusLights({ palette }: { palette: Palette }) {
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

  useEffect(() => {
    const m = new THREE.Matrix4();
    room.leds.forEach(([, x, y, z], i) => ref.current!.setMatrixAt(i, m.makeTranslation(x, y, z)));
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, []);

  useFrame(() => {
    const mesh = ref.current!;
    const { decoy, refused } = levelsAt(storyState.progress);
    colors.now.lerpColors(colors.idle, colors.amber, decoy).lerp(colors.danger, refused);
    room.leds.forEach(([rack], i) => mesh.setColorAt(i, rack === DECOY ? colors.now : colors.idle));
    mesh.instanceColor!.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, room.leds.length]}>
      <boxGeometry args={[0.07, 0.022, 0.01]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

const INTRUDER: [number, number][] = [
  [room.gateway[0], room.trunkZ],
  [DECOY_X - 0.03, room.trunkZ],
  [DECOY_X - 0.03, 0.02],
];
const REPORT: [number, number][] = [
  [DECOY_X + 0.04, 0.02],
  [DECOY_X + 0.04, room.desk[2]],
];

const intruder = () => levelsAt(storyState.progress).intruder;
const report = () => levelsAt(storyState.progress).report;

function Container({ palette }: { palette: Palette }) {
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const [off, on] = useMemo(() => [new THREE.Color(palette.accent).multiplyScalar(0.08), new THREE.Color(palette.accent)], [palette]);
  useFrame(() => {
    ref.current!.color.lerpColors(off, on, levelsAt(storyState.progress).container);
  });
  return (
    <mesh position={room.container as Vec3}>
      <boxGeometry args={[0.27, 0.19, 0.21]} />
      <meshBasicMaterial ref={ref} toneMapped={false} />
    </mesh>
  );
}

function Monitor({ palette }: { palette: Palette }) {
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const screen = useMemo(
    () => createScreen(palette, getComputedStyle(document.body).getPropertyValue("--font-mono") || "monospace"),
    [palette],
  );
  useEffect(() => () => screen.texture.dispose(), [screen]);
  useFrame(() => {
    const l = levelsAt(storyState.progress);
    screen.draw(l.lines);
    ref.current!.color.setScalar(0.06 + 0.94 * l.screen);
  });
  const [x, y, z] = room.screen.center;
  return (
    <mesh position={[x, y, z + 0.006]}>
      <planeGeometry args={room.screen.size as [number, number]} />
      <meshBasicMaterial ref={ref} map={screen.texture} toneMapped={false} />
    </mesh>
  );
}

const WIDE_ASPECT = 1.5;

/** Follows the scroll, and keeps the subject clear of the copy beside or below it. */
function Camera() {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const beside = size.width >= 1024;
    // Narrow screens widen the lens so the same objects still fit across.
    const fit = Math.max(1, (beside ? WIDE_ASPECT : 0.95) / aspect);
    cam.fov = Math.min(68, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(room.fov / 2)) * fit)));
    cam.setViewOffset(
      size.width,
      size.height,
      beside ? -size.width * 0.2 : 0,
      beside ? 0 : size.height * (size.width >= 640 ? 0.15 : 0.2),
      size.width,
      size.height,
    );
    cam.updateProjectionMatrix();
    storyState.invalidate();
  }, [get, size]);

  useFrame(({ camera }) => {
    const view = viewAt(storyState.progress);
    camera.position.set(...view.position);
    camera.lookAt(look.set(...view.target));
  }, -1);

  return null;
}

const connect = (invalidate: () => void) => {
  storyState.invalidate = invalidate;
};

export default function RoomCanvas({ onReady }: { onReady: () => void }) {
  const palette = useMemo(() => readPalette(), []);
  return (
    <Canvas
      flat
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: room.fov, near: 0.1, far: 60 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[palette.bg]} />
      <Suspense fallback={null}>
        <Camera />
        <Room palette={palette} />
        <StatusLights palette={palette} />
        <Signal points={INTRUDER} color={palette.danger} y={-0.05} progress={intruder} />
        <Signal points={REPORT} color={palette.accent} y={-0.05} progress={report} />
        <Container palette={palette} />
        <Monitor palette={palette} />
        <Labels labels={LABELS} opacity={(label) => labelOpacity(label.show, storyState.progress)} />
        <Ready connect={connect} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
