// Viewport heights. The original eye animation occupies the first four.
export const eyeSpan = 4;
export const passageSpan = 12;

// Journey progress is expressed in units of the original eye transition.
export function passageProgress(progress: number) {
  return Math.max(0, progress-1) * eyeSpan / passageSpan;
}
