/** Wait before the next recorded event: the real gap, without dead air or a blur. */
export const replayDelay = (from: number, to: number) => Math.min(1500, Math.max(200, to - from));
