"use client";

import { Component, useSyncExternalStore } from "react";

interface KeepFallbackProps {
  children: React.ReactNode;
  onError?: () => void;
}

/** A failed download or a lost graphics driver leaves the fallback in place. */
export class KeepFallback extends Component<KeepFallbackProps, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn("The 3D view could not load.", error);
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

let webgl: boolean | undefined;
/** React Three Fiber creates its context asynchronously, where no error boundary can see it fail. */
export const hasWebGL = () => {
  if (webgl === undefined) {
    const context = document.createElement("canvas").getContext("webgl2");
    webgl = context !== null;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webgl;
};
const never = () => () => {};

/** False on the server and during hydration. */
export const useWebGL = () => useSyncExternalStore(never, hasWebGL, () => false);
