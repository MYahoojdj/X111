const COLORS = ["#f6d27a", "#ffd85a", "#c8922e", "#fff6cc", "#ffffff"];

function burst(count: number, jackpot = false) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;inset:0;z-index:200;pointer-events:none;overflow:hidden;";
  document.body.appendChild(host);
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < count; index += 1) {
    const particle = document.createElement("i");
    const size = 5 + Math.random() * 7;
    particle.style.cssText = `position:absolute;top:-20px;left:${Math.random() * 100}%;width:${size}px;height:${size * 1.6}px;background:${COLORS[index % COLORS.length]};border-radius:2px;animation:jm-confetti-fall ${jackpot ? 1.8 : 1.35}s cubic-bezier(.2,.7,.35,1) forwards;animation-delay:${Math.random() * .22}s;`;
    fragment.appendChild(particle);
  }
  host.appendChild(fragment);
  window.setTimeout(() => host.remove(), jackpot ? 2400 : 1900);
}

export function fireGoldConfetti() {
  burst(70);
}

export function fireJackpotConfetti() {
  burst(120, true);
}
