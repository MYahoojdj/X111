"use client";

import { ctaLabelFromAction } from "@/lib/use-promo-cta";

export type PromotionData = {
  id: string;
  title: string;
  content?: string | null;
  image_url?: string | null;
  bg_color?: string | null;
  type: string;
  show_frequency?: string;
  // CTA — resolved externally (BannerSlider / LobbyPromotionToasts / etc.)
  // and passed in as onCtaClick. Cards are presentational only.
  cta_action?: string | null;
  cta_label?: string | null;
};

// ─── Banner ───────────────────────────────────────────────────────────────────
// Full-bleed image (object-right) with left-gradient text shield.
//
// variant="standalone" — card owns border + rounding.
// variant="inSlider"   — border/rounding stripped; slider container owns them.
//
// onCtaClick — when provided, whole card is clickable + amber CTA button shown.
// Button label is derived from promo.cta_label then promo.cta_action.

export function PromotionBannerCard({
  promo,
  onCtaClick,
  variant = "standalone",
}: {
  promo: PromotionData;
  onCtaClick?: () => void;
  variant?: "standalone" | "inSlider";
}) {
  const label = ctaLabelFromAction(promo.cta_action, promo.cta_label);

  // Poster layout: copy on the left, the artwork bleeds in from the right through
  // a soft mask and is tinted into the blue theme, so uploaded (off-palette)
  // banner images still sit in the design. bg_color is ignored on purpose.
  return (
    <div
      className={[
        "relative min-h-[236px] overflow-hidden bg-[linear-gradient(135deg,#0b1f4a_0%,#081431_55%,#050b1a_100%)]",
        variant === "standalone" ? "rounded-[32px] border border-bp-accent/25 shadow-[0_0_40px_rgba(43,140,255,0.18)]" : "",
        onCtaClick ? "cursor-pointer" : "",
      ].join(" ")}
      onClick={onCtaClick}
    >
      <div className="pointer-events-none absolute -left-16 -top-16 h-52 w-52 rounded-full bg-bp-accent/25 blur-3xl" />

      {promo.image_url ? (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-[68%]"
          style={{
            WebkitMaskImage: "linear-gradient(to left, #000 52%, transparent 100%)",
            maskImage: "linear-gradient(to left, #000 52%, transparent 100%)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={promo.image_url} alt="" className="h-full w-full object-cover object-center" />
          {/* blue tint: keeps luminance/detail, pulls the hues into the theme */}
          <div className="absolute inset-0 bg-bp-accent mix-blend-hue opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050b1a]/70 via-transparent to-transparent" />
        </div>
      ) : (
        <div className="pointer-events-none absolute -right-3 top-1 select-none text-[120px] font-black leading-none text-white/[0.05]">
          ★
        </div>
      )}

      <div className="relative z-10 flex min-h-[236px] flex-col justify-between p-5">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1 font-bp-mono text-[10px] font-bold uppercase tracking-[0.2em] text-sky-200 backdrop-blur">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-bp-accent" />
          Featured offer
        </span>

        <div>
          <h2 className="max-w-[66%] text-[24px] font-black leading-[1.05] tracking-tight text-bp-text">
            {promo.title}
          </h2>

          {promo.content && (
            <p className="mt-2 line-clamp-2 max-w-[58%] text-[12px] leading-relaxed text-white/55">
              {promo.content}
            </p>
          )}

          {onCtaClick && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onCtaClick(); }}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-bp-accent py-2 pl-5 pr-2 text-[12px] font-black text-white shadow-[0_0_24px_rgba(43,140,255,0.5)] transition-transform active:scale-[0.97]"
            >
              {label.replace(/s*[→>]+s*$/, "")}
              <span className="grid h-6 w-6 place-items-center rounded-full bg-white/20 text-[13px]">→</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Toast ────────────────────────────────────────────────────────────────────
// Compact notification-style card. Icon left, title + content centre,
// optional CTA button right.

export function PromotionToastCard({
  promo,
  onCtaClick,
}: {
  promo: PromotionData;
  onCtaClick?: () => void;
}) {
  const label = ctaLabelFromAction(promo.cta_action, promo.cta_label, true);

  return (
    <div
      className="flex items-center gap-3 overflow-hidden rounded-full border border-bp-accent/25 py-2 pl-2 pr-2.5 shadow-[0_0_24px_rgba(43,140,255,0.15)] backdrop-blur-xl"
      style={{ backgroundColor: promo.bg_color ?? "#0a1530" }}
    >
      {promo.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={promo.image_url} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-bp-accent/40" />
      )}

      <div className="min-w-0 flex-1 pl-1">
        <p className="text-sm font-bold text-bp-text">{promo.title}</p>
        {promo.content && (
          <p className="mt-0.5 text-[11px] leading-relaxed text-white/50 truncate">{promo.content}</p>
        )}
      </div>

      {onCtaClick && (
        <button
          type="button"
          onClick={onCtaClick}
          className="shrink-0 rounded-full bg-bp-accent px-4 py-2 text-[11px] font-black text-white shadow-[0_0_16px_rgba(43,140,255,0.45)] transition-all hover:opacity-90 active:scale-[0.97] whitespace-nowrap"
        >
          {label}
        </button>
      )}
    </div>
  );
}

// ─── Modal ────────────────────────────────────────────────────────────────────
// Rich overlay card. Image flushes to top edge; text + optional CTA in body.

export function PromotionModalCard({
  promo,
  onCtaClick,
}: {
  promo: PromotionData;
  onCtaClick?: () => void;
}) {
  const label = ctaLabelFromAction(promo.cta_action, promo.cta_label);

  return (
    <div
      className="x111-dialog-panel w-full overflow-hidden"
      style={promo.bg_color ? { backgroundColor: promo.bg_color } : undefined}
    >
      {promo.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={promo.image_url} alt="" className="h-48 w-full object-cover" />
      )}
      <div className="p-4 text-center">
        <h2 className="text-lg font-semibold leading-tight text-white">
          {promo.title}
        </h2>
        {promo.content && (
          <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{promo.content}</p>
        )}
        {onCtaClick && (
          <button
            type="button"
            onClick={onCtaClick}
            className="x111-primary x111-dialog-action mt-4 w-full"
          >
            {label}
          </button>
        )}
      </div>
    </div>
  );
}
