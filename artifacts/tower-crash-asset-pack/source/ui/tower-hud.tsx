import { TowerIcon, type TowerIconName } from "./tower-icons";

type StatProps = { icon: TowerIconName; label: string; value: string; accent?: boolean };
function Stat({ icon, label, value, accent }: StatProps) {
  return <div className="min-w-0 rounded-xl border border-white/15 bg-[#10243e]/[0.88] px-3 py-2 text-white shadow-lg backdrop-blur-sm">
    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/65"><TowerIcon name={icon} className="size-3.5"/>{label}</div>
    <div className={`truncate text-sm font-black ${accent ? "text-[#ffd348]" : "text-white"}`}>{value}</div>
  </div>;
}

export type TowerHudProps = {
  mode: "money" | "practice";
  floor: number;
  collectable: string;
  currentMultiplier: string;
  nextMultiplier: string;
  risk: string;
  combo?: number;
};

export function TowerHud(props: TowerHudProps) {
  return <div className="pointer-events-none flex w-full items-start justify-between gap-2" aria-label="Tower status">
    <div className="grid grid-cols-2 gap-2"><Stat icon="stack" label="Floor" value={String(props.floor)}/><Stat icon="coin" label={props.mode === "money" ? "Collectable" : "Score"} value={props.collectable} accent/></div>
    <div className="flex flex-col items-end gap-2">
      <span className="rounded-full border border-white/20 bg-[#10243e]/90 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-white">{props.mode === "practice" ? "PRACTICE · NO MONEY" : "BUILD / COLLECT · PKR"}</span>
      {props.mode === "money" ? <div className="grid grid-cols-3 gap-2"><Stat icon="target" label="Now" value={props.currentMultiplier}/><Stat icon="stack" label="Next" value={props.nextMultiplier} accent/><Stat icon="risk" label="Risk" value={props.risk}/></div> : <Stat icon="target" label="Perfect combo" value={String(props.combo ?? 0)} accent/>}
    </div>
  </div>;
}
