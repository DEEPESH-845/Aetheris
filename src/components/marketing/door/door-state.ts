/**
 * Written by GSAP and the pointer, read by three.js. Kept outside React so
 * nothing re-renders. The canvas draws only when `invalidate` is called.
 */
export const doorState = {
  /** The opening: 0 when the page loads, 1 once the door stands open. */
  intro: 0,
  /** The flight through the door, 0..1 across the pinned section. */
  scroll: 0,
  leanX: 0,
  leanY: 0,
  invalidate: () => {},
};
