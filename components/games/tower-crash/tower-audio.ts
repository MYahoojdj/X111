import { initializeAudioManager, playEffect, startBackground, stopBackground, stopEffects, unlockAudio } from "@/lib/audio-manager";
import { getSoundSettings, onSoundSettingsChange } from "@/lib/sound-settings";
const BASE="/sounds/tower-crash/";
const GAINS:Record<string,number>={button:.25,release:.30,fall:.20,"land-1":.65,"land-2":.65,"land-3":.65,perfect:.4,combo:.25,collect:.65,crash:.55,"debris-1":.18,"debris-2":.18,"top-reached":.65,error:.20};
export class TowerAudio {
  private readonly ambient=new Audio(BASE+"ambience.wav");
  private readonly crane=new Audio(BASE+"crane-loop.wav");
  private unlocked=false;
  private paused=false;
  private readonly cleanup:()=>void;
  private readonly settingsCleanup:()=>void;
  constructor(){
    this.ambient.loop=this.crane.loop=true;this.ambient.preload=this.crane.preload="none";
    this.cleanup=initializeAudioManager();startBackground(BASE+"music.wav");
    this.settingsCleanup=onSoundSettingsChange(()=>this.sync());document.addEventListener("visibilitychange",this.visibility);
  }
  private visibility=()=>{if(document.hidden)stopEffects(BASE);this.sync();};
  private sync(){const settings=getSoundSettings();this.ambient.volume=settings.sfx*.07;this.crane.volume=settings.sfx*.1;
    for(const loop of [this.ambient,this.crane]){if(!this.unlocked||document.hidden||settings.sfx===0||(loop===this.crane&&this.paused))loop.pause();else void loop.play().catch(()=>{});}}
  gesture(){this.unlocked=true;void unlockAudio().then(()=>this.sync());}
  setPaused(paused:boolean){this.paused=paused;this.sync();}
  cue(name:string){void playEffect(BASE+name+".wav",GAINS[name]??.3);}
  dispose(){this.ambient.pause();this.crane.pause();this.ambient.removeAttribute("src");this.crane.removeAttribute("src");this.settingsCleanup();this.cleanup();document.removeEventListener("visibilitychange",this.visibility);stopEffects(BASE);stopBackground(BASE+"music.wav");}
}
