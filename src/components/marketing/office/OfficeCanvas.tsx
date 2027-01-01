"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { Canvas, type RootState, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { gsap, prefersReducedMotion } from "@/lib/gsap-core";
import day from "./office-day.webp";
import decoyLight from "./office-decoy.webp";

/** The accent token in sRGB: three.js cannot read OKLCH. */
const ACCENT = "#e9b44c";
const MODEL = new URL("./office.glb", import.meta.url).href;

/** Same position as DECOY in scripts/office-scene.py. */
const DECOY = new THREE.Vector3(4.1, 1.05, 1.1);
const LABEL_AT = new THREE.Vector3(4.1, 2.35, 1.1);
/** The intruder's way in, along the floor: front edge, through the doorway, to the decoy. */
const ROUTE = [[0.3, 4], [0.3, 0.3], [2.1, 0.3], [2.1, 2.5], [4.1, 2.5], [4.1, 1.62]];
/** The still image in office-still.webp has this shape, so it lines up with the canvas. */
const FRAME = 1.25;
const FOV = 26;

export type OfficeView = "overview" | "decoy" | "report";

const VIEWS: Record<OfficeView, { camera: [number, number, number]; look: [number, number, number]; light: number; route: number }> = {
  overview: { camera: [14.5, 13.5, 18], look: [0.2, 0.2, 0.3], light: 1, route: 0 },
  decoy: { camera: [8.4, 4.4, 9.6], look: [3.7, 1, 1.1], light: 1.25, route: 1 },
  report: { camera: [12.4, 19.5, 23.5], look: [0.4, -1.2, 3.6], light: 1.1, route: 1 },
};

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const FRAGMENT = `uniform sampler2D day, decoy; uniform float light; varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(day, vUv).rgb + light * texture2D(decoy, vUv).rgb, 1.0);
  #include <colorspace_fragment>
}`;

function buildParts(model: THREE.Object3D, dayMap: THREE.Texture, decoyMap: THREE.Texture) {
  for (const map of [dayMap, decoyMap]) {
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
  }
  const geometry = (name: string) => (model.getObjectByName(name) as THREE.Mesh).geometry;
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < ROUTE.length; i++) {
    const [a, b] = [ROUTE[i - 1], ROUTE[i]].map(([x, z]) => new THREE.Vector3(x, 0.03, z));
    path.add(new THREE.LineCurve3(a, b));
  }
  return {
    room: geometry("room"),
    lamp: geometry("decoy"),
    route: new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 240, 0.028, 5),
    roomMaterial: new THREE.ShaderMaterial({
      uniforms: { day: { value: dayMap }, decoy: { value: decoyMap }, light: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }),
    lampMaterial: new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }),
    routeMaterial: new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }),
  };
}

const poseOf = (view: OfficeView) => ({
  camera: new THREE.Vector3(...VIEWS[view].camera),
  look: new THREE.Vector3(...VIEWS[view].look),
  light: VIEWS[view].light,
  route: VIEWS[view].route,
  flash: 0,
  leanX: 0,
  leanY: 0,
});

const spot = new THREE.Vector3();

/** Writes the pose into the scene and asks for one frame. Nothing renders in between. */
function draw(state: RootState, parts: ReturnType<typeof buildParts>, pose: ReturnType<typeof poseOf>, label: OfficeProps["label"]) {
  const { size, invalidate } = state;
  const camera = state.camera as THREE.PerspectiveCamera;
  // Keep the whole office in frame on narrow screens, the way object-contain treats the still image.
  const half = Math.tan((FOV * Math.PI) / 360) * Math.max(1, FRAME / (size.width / size.height));
  camera.fov = (Math.atan(half) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  camera.position.copy(pose.camera);
  camera.position.x += pose.leanX;
  camera.position.y += pose.leanY;
  camera.lookAt(pose.look);
  camera.updateMatrixWorld();
  parts.roomMaterial.uniforms.light.value = pose.light + pose.flash;
  parts.lampMaterial.color.set(ACCENT).multiplyScalar(1 + pose.flash * 0.35);
  parts.route.setDrawRange(0, Math.floor((parts.route.index!.count * pose.route) / 30) * 30);
  if (label.current) {
    const p = spot.copy(LABEL_AT).project(camera);
    label.current.style.transform = `translate(${((p.x + 1) / 2) * size.width}px, ${((1 - p.y) / 2) * size.height}px)`;
  }
  invalidate();
}

interface OfficeProps {
  view: OfficeView;
  /** Goes up by one per recorded command; each one flashes the decoy. */
  recorded: number;
  label: React.RefObject<HTMLDivElement | null>;
  onDecoyClick?: () => void;
  onReady: () => void;
  onLost: () => void;
}

function Office({ view, recorded, label, onDecoyClick, onReady, onLost }: OfficeProps) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const model = useLoader(GLTFLoader, MODEL);
  const [dayMap, decoyMap] = useLoader(THREE.TextureLoader, [day.src, decoyLight.src]);
  const [parts] = useState(() => buildParts(model.scene, dayMap, decoyMap));
  const [pose] = useState(() => poseOf(view));
  const update = useCallback(() => draw(get(), parts, pose, label), [get, parts, pose, label]);

  useEffect(
    () => () => {
      for (const part of [parts.route, parts.roomMaterial, parts.lampMaterial, parts.routeMaterial]) part.dispose();
    },
    [parts],
  );

  useEffect(update, [update, size]);

  useEffect(() => {
    const to = VIEWS[view];
    const timing = { duration: prefersReducedMotion() ? 0 : 1.5, ease: "power3.inOut", overwrite: "auto" as const };
    const tweens = [
      gsap.to(pose.camera, { x: to.camera[0], y: to.camera[1], z: to.camera[2], ...timing }),
      gsap.to(pose.look, { x: to.look[0], y: to.look[1], z: to.look[2], ...timing }),
      gsap.to(pose, { light: to.light, route: to.route, ...timing, onUpdate: update, onComplete: update }),
    ];
    return () => tweens.forEach((t) => t.kill());
  }, [view, pose, update]);

  useEffect(() => {
    if (!recorded || prefersReducedMotion()) return;
    const tween = gsap.fromTo(pose, { flash: 1.1 }, { flash: 0, duration: 0.7, ease: "power2.out", onUpdate: update });
    return () => {
      tween.kill();
    };
  }, [recorded, pose, update]);

  // A small lean towards the pointer, so the model reads as an object with depth.
  useEffect(() => {
    if (prefersReducedMotion() || !window.matchMedia("(hover: hover) and (min-width: 1024px)").matches) return;
    const x = gsap.quickTo(pose, "leanX", { duration: 0.9, ease: "power3", onUpdate: update });
    const y = gsap.quickTo(pose, "leanY", { duration: 0.9, ease: "power3", onUpdate: update });
    const onMove = (e: PointerEvent) => {
      x(((e.clientX / window.innerWidth) * 2 - 1) * 0.8);
      y((1 - (e.clientY / window.innerHeight) * 2) * 0.5);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      x.tween.kill();
      y.tween.kill();
    };
  }, [pose, update]);

  useEffect(() => {
    const canvas = get().gl.domElement;
    const frame = requestAnimationFrame(onReady);
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [get, onReady, onLost]);

  const point = (over: boolean) => {
    if (over && !onDecoyClick) return;
    get().gl.domElement.style.cursor = over ? "pointer" : "";
    gsap.to(pose, { flash: over ? 0.6 : 0, duration: 0.2, overwrite: "auto", onUpdate: update });
  };

  return (
    <>
      <mesh geometry={parts.room} material={parts.roomMaterial} />
      <mesh geometry={parts.lamp} material={parts.lampMaterial} />
      <mesh geometry={parts.route} material={parts.routeMaterial} />
      <mesh
        position={DECOY}
        visible={false}
        onClick={() => {
          point(false);
          onDecoyClick?.();
        }}
        onPointerOver={() => point(true)}
        onPointerOut={() => point(false)}
      >
        <boxGeometry args={[1.1, 2.3, 1.1]} />
      </mesh>
    </>
  );
}

export default function OfficeCanvas(props: OfficeProps) {
  return (
    <Canvas flat frameloop="demand" dpr={[1, 2]} camera={{ fov: FOV, near: 1, far: 80 }} gl={{ antialias: true, alpha: true, stencil: false }}>
      {/* Without this boundary the canvas itself suspends, and StrictMode then destroys its context. */}
      <Suspense fallback={null}>
        <Office {...props} />
      </Suspense>
    </Canvas>
  );
}
