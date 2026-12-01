import confetti from "canvas-confetti";

const WIN_COLORS = ["#2b8cff", "#5eead4", "#ffffff", "#2472fb", "#a78bfa"];
const CASHOUT_COLORS = ["#10b981", "#34d399", "#6ee7b7", "#ffffff"];
const GOLD_COLORS = ["#f6d27a", "#ffd85a", "#c8922e", "#fff6cc", "#ffffff"];

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function fireWinConfetti() {
  confetti({
    particleCount: 110,
    spread: 65,
    origin: { y: 0.65 },
    colors: WIN_COLORS,
    ticks: 220,
    scalar: 1.1,
  });
  setTimeout(() => {
    confetti({
      particleCount: 55,
      spread: 85,
      origin: { y: 0.6 },
      colors: WIN_COLORS,
      startVelocity: 22,
      ticks: 160,
    });
  }, 130);
}

export function fireCashoutConfetti() {
  confetti({
    particleCount: 70,
    spread: 55,
    origin: { y: 0.65 },
    colors: CASHOUT_COLORS,
    ticks: 190,
    scalar: 1.05,
  });
}

export function fireGoldConfetti() {
  if (reducedMotion()) return;
  confetti({
    particleCount: 150,
    spread: 78,
    startVelocity: 34,
    origin: { y: 0.64 },
    colors: GOLD_COLORS,
    ticks: 240,
    scalar: 1.15,
  });
}

export function fireJackpotConfetti() {
  if (reducedMotion()) return;
  const burst = (originX: number, angle: number) => confetti({
    particleCount: 160,
    spread: 92,
    startVelocity: 48,
    angle,
    origin: { x: originX, y: 0.72 },
    colors: GOLD_COLORS,
    ticks: 300,
    scalar: 1.28,
  });
  burst(0.18, 62);
  burst(0.82, 118);
  window.setTimeout(() => {
    confetti({
      particleCount: 220,
      spread: 120,
      startVelocity: 38,
      origin: { y: 0.5 },
      colors: GOLD_COLORS,
      ticks: 340,
      scalar: 1.35,
    });
  }, 260);
}
