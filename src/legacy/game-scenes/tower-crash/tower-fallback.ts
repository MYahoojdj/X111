import { BLOCK_PALETTES, type BlockPalette } from "./tower-models";

export type FallbackPlacement = Readonly<{ x: number; y: number; palette: BlockPalette; rotation?: number }>;

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`;

export function drawFallbackTower(context: CanvasRenderingContext2D, width: number, height: number, placements: readonly FallbackPlacement[]) {
  const scale = Math.min(width / 4.2, height / 8.5);
  context.clearRect(0, 0, width, height);
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#4b92df"); sky.addColorStop(0.58, "#86caf1"); sky.addColorStop(1, "#dbf1f1");
  context.fillStyle = sky; context.fillRect(0, 0, width, height);
  context.save(); context.translate(width / 2, height * 0.82);
  drawFoundation(context, scale);
  placements.forEach((placement) => drawFallbackBlock(context, placement, scale));
  context.restore();
}

export function drawFallbackBlock(context: CanvasRenderingContext2D, placement: FallbackPlacement, scale: number) {
  const w = scale, h = scale * 0.78, d = scale * 0.12;
  context.save(); context.translate(placement.x * scale, -placement.y * h - h / 2); context.rotate(placement.rotation ?? 0);
  context.fillStyle = "rgba(33,53,76,.18)"; context.beginPath(); context.ellipse(0, h * 0.57, w * 0.48, h * 0.13, 0, 0, Math.PI * 2); context.fill();
  context.fillStyle = "#29394a"; context.beginPath(); context.moveTo(w/2, -h/2); context.lineTo(w/2+d, -h/2-d); context.lineTo(w/2+d,h/2-d); context.lineTo(w/2,h/2); context.closePath(); context.fill();
  const frame = context.createLinearGradient(-w/2,-h/2,w/2,h/2); frame.addColorStop(0,"#ffffff55"); frame.addColorStop(.25,hex(BLOCK_PALETTES[placement.palette])); frame.addColorStop(1,"#203144");
  context.fillStyle = frame; roundedRect(context,-w/2,-h/2,w,h,h*.12); context.fill();
  const inset = context.createLinearGradient(0,-h*.28,0,h*.28); inset.addColorStop(0,"#fff0a1"); inset.addColorStop(.5,"#ffd348"); inset.addColorStop(1,"#d58a13");
  context.fillStyle = inset; roundedRect(context,-w*.31,-h*.27,w*.62,h*.54,h*.08); context.fill();
  context.fillStyle = "#e3edf0";
  for (const [x,y] of [[-.39,-.3],[.39,-.3],[-.39,.3],[.39,.3]]) { context.beginPath(); context.arc(x*w,y*h,h*.055,0,Math.PI*2); context.fill(); }
  context.restore();
}

function drawFoundation(context: CanvasRenderingContext2D, scale: number) {
  context.fillStyle = "#7f8c91"; roundedRect(context,-scale*.92,-scale*.08,scale*1.84,scale*.3,scale*.06); context.fill();
  context.fillStyle = "#f0b824"; context.fillRect(-scale*.84,-scale*.1,scale*1.68,scale*.08);
  context.fillStyle = "#273442"; for(let x=-.8;x<.8;x+=.3) context.fillRect(x*scale,-scale*.1,scale*.14,scale*.08);
}

function roundedRect(context: CanvasRenderingContext2D, x:number,y:number,w:number,h:number,r:number) {
  context.beginPath(); context.roundRect(x,y,w,h,r);
}
