import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { workspaceRoot } from "./tower-crash-pack-utils.mjs";

const root = workspaceRoot();
const source = path.join(root, "art-src/tower-crash");
const outputs = [
  { id:"BG01", master:"clouds.png", out:"public/games/tower-crash/clouds.webp", width:1024,height:512,alpha:true,fit:"contain",quality:88 },
  { id:"BG02", master:"city.png", out:"public/games/tower-crash/city.webp", width:2048,height:768,alpha:true,fit:"contain",quality:88 },
  { id:"BG03", master:"hills.png", out:"public/games/tower-crash/hills.webp", width:2048,height:768,alpha:true,fit:"contain",quality:88 },
  { id:"BG04", master:"yard.png", out:"public/games/tower-crash/yard.webp", width:2048,height:640,alpha:true,fit:"contain",quality:88 },
  { id:"TX01", source:"earth-generated-source.png", master:"earth.png", out:"public/games/tower-crash/earth.webp", width:1024,height:1024,alpha:false,fit:"cover",quality:48,seamless:true,blur:.45 },
  { id:"TX02", source:"brushed-metal-generated-source.png", master:"brushed-metal.png", out:"public/games/tower-crash/brushed-metal.webp", width:512,height:512,alpha:false,fit:"cover",quality:84,seamless:true },
  { id:"TX03", master:"gold-panel.png", out:"public/games/tower-crash/gold-panel.webp", width:512,height:512,alpha:false,fit:"cover",quality:88 },
  { id:"MK01", master:"cover.png", out:"public/games/tower-crash/cover.webp", width:900,height:1600,alpha:false,fit:"cover",quality:88 },
  { id:"MK02", master:"loading.png", out:"public/brand/loading/tower-crash.webp", width:1080,height:1920,alpha:false,fit:"cover",quality:88 },
  { id:"MK03", master:"promo.png", out:"public/brand/promotions/games/tower-crash.webp", width:1200,height:400,alpha:false,fit:"cover",quality:88 },
  { id:"MK04", master:"icon.png", out:"public/games/tower-crash/icon.webp", width:512,height:512,alpha:false,fit:"cover",quality:90 },
];

async function cloudUvs(file) {
  const { data, info } = await sharp(file).ensureAlpha().resize(1024,512,{fit:"contain",background:{r:0,g:0,b:0,alpha:0}}).raw().toBuffer({resolveWithObject:true});
  const active=[]; for(let x=0;x<info.width;x++){let found=false;for(let y=0;y<info.height;y++){if(data[(y*info.width+x)*4+3]>14){found=true;break;}}active.push(found);}
  const segments=[];let start=-1;for(let x=0;x<=active.length;x++){if(active[x]&&start<0)start=x;if((!active[x]||x===active.length)&&start>=0){if(x-start>6)segments.push([start,x-1]);start=-1;}}
  return segments.slice(0,3).map(([x0,x1])=>{let y0=info.height,y1=0;for(let x=x0;x<=x1;x++)for(let y=0;y<info.height;y++)if(data[(y*info.width+x)*4+3]>14){y0=Math.min(y0,y);y1=Math.max(y1,y);}return {x:x0/info.width,y:y0/info.height,width:(x1-x0+1)/info.width,height:(y1-y0+1)/info.height};});
}

const metadata=[];
for(const asset of outputs){
  const input=path.join(source,asset.source??asset.master); try{await fs.access(input);}catch{throw new Error(`Missing required source: ${input}`);}
  const inputMeta=await sharp(input).metadata(); if(asset.alpha&&!inputMeta.hasAlpha)throw new Error(`${asset.id} requires genuine alpha`);
  const target=path.join(root,asset.out); await fs.mkdir(path.dirname(target),{recursive:true});
  let pipeline = sharp(input);
  if(asset.seamless){
    const half=await pipeline.resize(Math.ceil(asset.width/2),Math.ceil(asset.height/2),{fit:"cover"}).png().toBuffer();
    const right=await sharp(half).flop().png().toBuffer(),bottom=await sharp(half).flip().png().toBuffer(),corner=await sharp(half).flip().flop().png().toBuffer();
    const tiled=await sharp({create:{width:asset.width,height:asset.height,channels:3,background:"#000"}}).composite([{input:half,left:0,top:0},{input:right,left:Math.floor(asset.width/2),top:0},{input:bottom,left:0,top:Math.floor(asset.height/2)},{input:corner,left:Math.floor(asset.width/2),top:Math.floor(asset.height/2)}]).png().toBuffer();
    await fs.writeFile(path.join(source,asset.master),tiled); pipeline=sharp(tiled);
  }
  pipeline=pipeline.resize(asset.width,asset.height,{fit:asset.fit,position:"centre",background:{r:0,g:0,b:0,alpha:0}});
  if(asset.blur) pipeline=pipeline.blur(asset.blur);
  await pipeline.webp({quality:asset.quality,alphaQuality:95,smartSubsample:true,effort:6}).toFile(target);
  const result=await sharp(target).metadata(),stat=await fs.stat(target);
  metadata.push({...asset,path:`/${asset.out.replaceAll("\\","/").replace(/^public\//,"")}`,bytes:stat.size,sourceWidth:inputMeta.width,sourceHeight:inputMeta.height,hasAlpha:result.hasAlpha,uvs:asset.id==="BG01"?await cloudUvs(input):undefined});
}

const f00=path.join(source,"style-frame.png");
await sharp(f00).resize(1080,1920,{fit:"cover",position:"centre"}).png({compressionLevel:9}).toFile(path.join(source,"style-frame-1080x1920.png"));

const cards=[]; const items=[{id:"F00",file:f00},...outputs.map(x=>({id:x.id,file:path.join(root,x.out)}))];
for(let i=0;i<items.length;i++){
  const item=items[i],thumb=await sharp(item.file).resize(360,260,{fit:"contain",background:"#17304a"}).png().toBuffer();
  const label=Buffer.from(`<svg width="360" height="300"><rect width="360" height="300" rx="18" fill="#10243e"/><text x="18" y="286" fill="#fff0a1" font-family="Arial" font-size="20" font-weight="700">${item.id}</text></svg>`);
  cards.push({input:label,left:(i%3)*380,top:Math.floor(i/3)*320},{input:thumb,left:(i%3)*380,top:Math.floor(i/3)*320});
}
const sheet=sharp({create:{width:1140,height:1280,channels:3,background:"#071827"}}).composite(cards).png();
await fs.mkdir(path.join(source,"previews"),{recursive:true}); await sheet.toFile(path.join(source,"previews/contact-sheet.png"));
await sharp(path.join(source,"previews/contact-sheet.png")).webp({quality:88}).toFile(path.join(root,"public/games/tower-crash/contact-sheet.webp"));
// The procedural preview is captured from the actual Three.js modules, never drawn as a stand-in SVG.
for (const name of ["procedural-preview.png", "procedural-preview-mobile.png"]) {
  const preview = path.join(source,"previews",name);
  if (await fs.stat(preview).catch(() => null)) await fs.copyFile(preview,path.join(root,"public/games/tower-crash",name));
}
await fs.writeFile(path.join(source,"build-metadata.json"),JSON.stringify({version:1,generatedAt:new Date().toISOString(),assets:metadata},null,2)+"\n");
console.log(`Built ${metadata.length} runtime images and contact sheet.`);
