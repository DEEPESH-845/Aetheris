/**
 * Scroll progress written by GSAP and read by three.js. Kept outside React so
 * scrubbing never re-renders. The canvas draws only when `invalidate` is called.
 */
export const storyState = {
  progress: 0,
  invalidate: () => {},
};
