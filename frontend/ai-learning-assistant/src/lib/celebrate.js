const COLORS = ["#6d3df0", "#ff7a1a", "#ffc857", "#4fd1a1", "#ffffff"];

/** The "Gobez!" moment: a short confetti burst (skipped for reduced-motion users). */
export const celebrate = async () => {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const { default: confetti } = await import("canvas-confetti"); // loaded only when celebrating
  const burst = (originX, angle) =>
    confetti({ particleCount: 70, angle, spread: 65, startVelocity: 48, origin: { x: originX, y: 0.65 }, colors: COLORS });
  burst(0.15, 60);
  burst(0.85, 120);
};
