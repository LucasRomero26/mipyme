// Runs `onFrame` with an ease-out progress from 0 to 1 over `ms`, starting after `delay`. Returns a cancel function.
export function animateProgress(ms: number, onFrame: (progress: number) => void, delay = 0): () => void {
  let frame = 0;
  const start = performance.now() + delay;
  const tick = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - start) / ms));
    onFrame(1 - Math.pow(1 - k, 3));
    if (k < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
