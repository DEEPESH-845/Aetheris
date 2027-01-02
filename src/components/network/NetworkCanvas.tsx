"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { type DecoyState, PLACE_KEYS, type Place } from "@/lib/decoy-state";
import { gsap, prefersReducedMotion } from "@/lib/gsap-core";
import day from "./network-day.webp";
import glow from "./network-glow.webp";

const MODEL = new URL("./network.glb", import.meta.url).href;

/** Tokens in sRGB: three.js cannot read OKLCH. */
const ACCENT = "#e9b44c";
const DANGER = "#ef5350";
const IDLE = "#8d949c";
const LINE = "#6b7178";

/** Where decoys stand on a place. Matches the clear front half in scripts/network-scene.py. */
// shortcut: the model shows 8 decoys per place, the list shows all. Add a second tile size when a team needs more.
const SLOTS = [-2.4, -0.8, 0.8, 2.4].flatMap((x) => [[x, 0.1], [x, 1.65]]).sort((a, b) => b[1] - a[1]);

const FOV = 26;
type Spots = Record<Place, [number, number]>;

/** Aims a camera along `direction` and frames every place, whatever the panel's shape. */
function layoutOf(at: Spots, direction: THREE.Vector3) {
  const back = direction.normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  // Each platform is 7 by 5, with props up to 2.6 high and its label in front.
  const corners = Object.values(at).flatMap(([x, z]) =>
    [-3.5, 3.5].flatMap((dx) => [[2.6, -2.5], [-0.4, -2.5], [-0.4, 3.4]].map(([y, dz]) => new THREE.Vector3(x + dx, y, z + dz))),
  );
  // Along one screen axis, the closest distance and the centre at which every corner is inside the view.
  const fit = (axis: THREE.Vector3, tan: number) => {
    const high = Math.max(...corners.map((c) => c.dot(axis) + c.dot(back) * tan));
    const low = Math.min(...corners.map((c) => c.dot(axis) - c.dot(back) * tan));
    return { distance: (high - low) / 2 / tan, centre: (high + low) / 2 };
  };
  const frame = (aspect: number) => {
    const tan = Math.tan((FOV * Math.PI) / 360) * 0.94;
    const [x, y] = [fit(right, tan * aspect), fit(up, tan)];
    return { distance: Math.max(x.distance, y.distance), target: right.clone().multiplyScalar(x.centre).addScaledVector(up, y.centre) };
  };
  return { at, back, frame };
}

/** Places run across a wide panel and stack on a phone. The offsets keep them level on screen for each direction. */
const WIDE = layoutOf({ edge: [-8, 3.3], office: [0, 0], cloud: [8, -3.3] }, new THREE.Vector3(0.42, 0.78, 1));
const TALL = layoutOf({ edge: [2.5, 8.4], office: [0, 0], cloud: [-2.5, -8.4] }, new THREE.Vector3(0.3, 1.15, 1));

const LOOK: Record<DecoyState, { light: number; lamp: string; solid: boolean }> = {
  quiet: { light: 0, lamp: IDLE, solid: true },
  touched: { light: 1, lamp: ACCENT, solid: true },
  inside: { light: 1.3, lamp: DANGER, solid: true },
  offline: { light: 0, lamp: IDLE, solid: false },
  waiting: { light: 0, lamp: IDLE, solid: false },
};

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const FRAGMENT = `uniform sampler2D day, glow; uniform vec3 tint; uniform float light; varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(day, vUv).rgb + light * tint * texture2D(glow, vUv).r, 1.0);
  #include <colorspace_fragment>
}`;

const bakedMaterial = (dayMap: THREE.Texture, glowMap: THREE.Texture) =>
  new THREE.ShaderMaterial({
    uniforms: { day: { value: dayMap }, glow: { value: glowMap }, tint: { value: new THREE.Color(ACCENT) }, light: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });

const boxEdges = (w: number, h: number, d: number) => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));

function loadParts(model: THREE.Object3D, dayMap: THREE.Texture, glowMap: THREE.Texture) {
  for (const map of [dayMap, glowMap]) {
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
  }
  const geometry = (name: string) => (model.getObjectByName(name) as THREE.Mesh).geometry;
  return {
    tile: geometry("tile"),
    lamp: geometry("decoy"),
    places: Object.fromEntries(PLACE_KEYS.map((p) => [p, geometry(p)])) as Record<Place, THREE.BufferGeometry>,
    plain: bakedMaterial(dayMap, glowMap),
    ghost: boxEdges(0.9, 2.1, 0.9),
    plinth: boxEdges(1.3, 0.08, 1.3),
    frame: boxEdges(7.3, 0.5, 5.3),
  };
}
type Parts = ReturnType<typeof loadParts>;

export interface CanvasDecoy {
  id: string;
  place: Place;
  state: DecoyState;
}

export interface NetworkCanvasProps {
  decoys: CanvasDecoy[];
  selected: string | null;
  /** The user chose `selected`, so the camera may leave the other places. */
  focused: boolean;
  onSelect: (id: string | null) => void;
  /** Set while the user is choosing a place for a new decoy. */
  placing: Place | null;
  onPlace: (place: Place) => void;
  /** HTML labels to keep over the model: one per place, and one for the selected decoy. */
  labelsRef: React.RefObject<Partial<Record<Place | "decoy", HTMLElement | null>>>;
  onReady: () => void;
  onLost: () => void;
}

function Ghost({ geometry, y, color }: { geometry: THREE.BufferGeometry; y: number; color: string }) {
  return (
    <lineSegments geometry={geometry} position-y={y} ref={(line) => void line?.computeLineDistances()}>
      <lineDashedMaterial color={color} dashSize={0.14} gapSize={0.1} toneMapped={false} />
    </lineSegments>
  );
}

function useCursor() {
  const get = useThree((s) => s.get);
  return (cursor: string) => {
    get().gl.domElement.style.cursor = cursor;
  };
}

function DecoyTile({ parts, state, selected, position, onSelect }: { parts: Parts; state: DecoyState; selected: boolean; position: [number, number, number]; onSelect: () => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const setCursor = useCursor();
  const [material] = useState(() => parts.plain.clone());
  const look = LOOK[state];

  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    const { light, tint } = material.uniforms;
    tint.value.set(look.lamp);
    const tween = gsap.to(light, { value: look.light, duration: prefersReducedMotion() ? 0 : 0.4, ease: "power2.out", onUpdate: () => invalidate(), onComplete: () => invalidate() });
    return () => {
      tween.kill();
    };
  }, [material, look, invalidate]);

  return (
    <group position={position}>
      {look.solid ? (
        <>
          <mesh geometry={parts.tile} material={material} />
          <mesh geometry={parts.lamp}>
            <meshBasicMaterial color={look.lamp} toneMapped={false} />
          </mesh>
        </>
      ) : (
        <Ghost geometry={parts.ghost} y={1.13} color={IDLE} />
      )}
      {(selected || !look.solid) && (
        <lineSegments geometry={parts.plinth} position-y={0.05} scale={selected ? 1.08 : 1}>
          <lineBasicMaterial color={selected ? ACCENT : LINE} toneMapped={false} />
        </lineSegments>
      )}
      <mesh
        position-y={1.1}
        visible={false}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={() => setCursor("pointer")}
        onPointerOut={() => setCursor("")}
      >
        <boxGeometry args={[1.4, 2.2, 1.4]} />
      </mesh>
    </group>
  );
}

const spot = new THREE.Vector3();
const aim = new THREE.Vector3();

function Network({ decoys, selected, focused, onSelect, placing, onPlace, labelsRef, onReady, onLost }: NetworkCanvasProps) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const canvas = useThree((s) => s.gl.domElement);
  const setCursor = useCursor();
  const model = useLoader(GLTFLoader, MODEL);
  const [dayMap, glowMap] = useLoader(THREE.TextureLoader, [day.src, glow.src]);
  const [parts] = useState(() => loadParts(model.scene, dayMap, glowMap));
  const layout = size.width < size.height * 1.3 ? TALL : WIDE;

  const placed = useMemo(() => {
    const used: Partial<Record<Place, number>> = {};
    return decoys.flatMap((d) => {
      const n = used[d.place] ?? 0;
      used[d.place] = n + 1;
      if (n >= SLOTS.length) return [];
      const [x, z] = layout.at[d.place];
      return [{ ...d, position: [x + SLOTS[n][0], 0, z + SLOTS[n][1]] as [number, number, number] }];
    });
  }, [decoys, layout]);
  const focus = placed.find((d) => d.id === selected)?.position;
  const [fx, fz] = focus ? [focus[0], focus[2]] : [0, 0];

  const [pose] = useState(() => ({ x: 0, z: 0, near: 0 }));
  const draw = useCallback(() => {
    const { camera: any, invalidate } = get();
    const camera = any as THREE.PerspectiveCamera;
    const { distance, target } = layout.frame(size.width / size.height);
    aim.copy(target).lerp(spot.set(pose.x, 1, pose.z), pose.near);
    camera.position.copy(aim).addScaledVector(layout.back, distance * (1 - 0.45 * pose.near));
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const pin = (el: HTMLElement | null | undefined, x: number, y: number, z: number) => {
      if (!el) return;
      const p = spot.set(x, y, z).project(camera);
      el.style.transform = `translate(${((p.x + 1) / 2) * size.width}px, ${((1 - p.y) / 2) * size.height}px)`;
    };
    for (const p of PLACE_KEYS) pin(labelsRef.current[p], layout.at[p][0], -0.4, layout.at[p][1] + 2.8);
    if (focus) pin(labelsRef.current.decoy, focus[0], 2.3, focus[2]);
    invalidate();
  }, [get, layout, size, pose, labelsRef, focus]);

  // Choosing a decoy moves the camera in on it. Letting go shows every place again.
  const near = focused && focus !== undefined && !placing;
  useEffect(() => {
    draw();
    const tween = gsap.to(pose, {
      ...(near && { x: fx, z: fz }),
      near: near ? 1 : 0,
      duration: prefersReducedMotion() ? 0 : 0.6,
      ease: "power3.out",
      onUpdate: draw,
      onComplete: draw,
    });
    return () => {
      tween.kill();
    };
  }, [draw, pose, near, fx, fz]);

  useEffect(
    () => () => {
      for (const part of [parts.plain, parts.ghost, parts.plinth, parts.frame]) part.dispose();
    },
    [parts],
  );

  useEffect(() => {
    const frame = requestAnimationFrame(onReady);
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [canvas, onReady, onLost]);

  return (
    <>
      {PLACE_KEYS.map((p) => {
        const [x, z] = layout.at[p];
        return (
          <group key={p} position={[x, 0, z]}>
            <mesh
              geometry={parts.places[p]}
              material={parts.plain}
              onClick={placing ? () => onPlace(p) : undefined}
              onPointerOver={placing ? () => setCursor("pointer") : undefined}
              onPointerOut={placing ? () => setCursor("") : undefined}
            />
            {placing === p && (
              <lineSegments geometry={parts.frame} position-y={-0.2}>
                <lineBasicMaterial color={ACCENT} toneMapped={false} />
              </lineSegments>
            )}
          </group>
        );
      })}
      {placed.map((d) => (
        <DecoyTile key={d.id} parts={parts} state={d.state} selected={d.id === selected} position={d.position} onSelect={() => onSelect(d.id)} />
      ))}
    </>
  );
}

export default function NetworkCanvas(props: NetworkCanvasProps) {
  return (
    <Canvas flat frameloop="demand" dpr={[1, 2]} onPointerMissed={() => props.onSelect(null)} camera={{ fov: FOV, near: 1, far: 200 }} gl={{ antialias: true, alpha: true, stencil: false }}>
      {/* Without this boundary the canvas itself suspends, and StrictMode then destroys its context. */}
      <Suspense fallback={null}>
        <Network {...props} />
      </Suspense>
    </Canvas>
  );
}
