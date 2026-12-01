export function DeckAircraft({ className = "block w-full -rotate-[14deg] overflow-visible drop-shadow-[0_0_12px_#ff526d66]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 128 51" className={className} data-flight-aircraft aria-hidden="true">
      <path d="M2 34 27 27 34 33 12 39Z" fill="var(--airframe-trail, #ff9c79)" opacity=".42" />
      <path d="M23 34 39 26 34 13 44 10 59 19 82 14Q96 5 107 10L126 15 110 24 79 29 86 37 74 43 59 33 42 36 31 41Z" fill="var(--airframe, #d8274d)" stroke="var(--airframe-edge, #ff6581)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="m42 29 17-9 14 7-19 6Z" fill="var(--airframe-wing, #ff7089)" />
      <path d="m82 22 12-10 13 1 5 3-16 6Z" fill="#16151e" stroke="#ff91a4" strokeWidth="1.15" />
      <path d="m64 33 13 7 5-3-7-7Z" fill="#9a173a" />
      <path d="m33 31 13-4" stroke="#ffd1d9" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function DeckAvatar({ className = "size-8" }: { className?: string }) {
  return (
    <span aria-hidden className={`grid ${className} shrink-0 place-items-center overflow-hidden rounded-full border border-[#476686] bg-gradient-to-br from-[#365d88] via-[#223a57] to-[#142238]`}>
      <DeckAircraft className="w-[83%] -rotate-[24deg] drop-shadow-[0_2px_3px_#0009]" />
    </span>
  );
}
