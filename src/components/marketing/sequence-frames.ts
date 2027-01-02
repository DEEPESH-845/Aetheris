/** Layout of the frame sheets written by `assets/blender/objects.py`. Keep in step with its COLS and ROWS. */
const COLS = 6;
const ROWS = 5;
export const LAST_FRAME = COLS * ROWS - 1;

/** The part of a sheet that holds a frame. Frames run left to right, then down. */
export function frameRect(frame: number, sheetWidth: number, sheetHeight: number) {
  const i = Math.min(LAST_FRAME, Math.max(0, Math.round(frame)));
  const w = sheetWidth / COLS;
  const h = sheetHeight / ROWS;
  return { x: (i % COLS) * w, y: Math.floor(i / COLS) * h, w, h };
}
