"use client";

import { type ComponentType, Component, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** React Three Fiber creates its context asynchronously, where no error boundary can see it fail. */
function hasWebGL(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}

/** A lost download must not take the page down with it. */
class Boundary extends Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error("Landing scene failed, showing still frames instead", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface StageProps {
  /** The scene, loaded on demand. Calls `onReady` once it has everything it draws. */
  scene: ComponentType<{ onReady: () => void }>;
  /** Called when there will be no scene, so the page can show stills. */
  onError: () => void;
  onReady?: () => void;
}

/** Loads a 3D scene shortly before it is scrolled to, and fades it in once it can draw. */
export function Stage({ scene: Scene, onError, onReady }: StageProps) {
  const root = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const show = useCallback(() => {
    setReady(true);
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    if (!hasWebGL()) {
      onError();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [onError]);

  return (
    <div
      ref={root}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 -z-10 transition-[opacity] duration-700 ease-out",
        ready ? "opacity-100" : "opacity-0",
      )}
    >
      {near && (
        <Boundary onError={onError}>
          <Scene onReady={show} />
        </Boundary>
      )}
    </div>
  );
}
