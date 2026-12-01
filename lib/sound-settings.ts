const LS_KEY = "bp_sound";
const MUTE_KEY = "bp_sound_muted";
const CHANGE_EVENT = "bp:sound";

export interface SoundSettings {
    sfx: number;        // 0–1, covers button clicks + action SFX
    bgMusic: number;    // 0–1, covers ambient loops
    vibration: boolean; // haptic feedback on win/loss
}

const DEFAULTS: SoundSettings = { sfx: 0.55, bgMusic: 0.25, vibration: true };

function readStoredSettings(): SoundSettings {
    if (typeof window === "undefined") return DEFAULTS;
    try {
        const raw = localStorage.getItem(LS_KEY);
        if (!raw) return DEFAULTS;
        return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch {
        return DEFAULTS;
    }
}

export function isSoundMuted(): boolean {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(MUTE_KEY) === "1";
}

export function getSoundSettings(): SoundSettings {
    const settings = readStoredSettings();
    return isSoundMuted() ? { ...settings, sfx: 0, bgMusic: 0 } : settings;
}

export function setSoundSettings(patch: Partial<SoundSettings>): SoundSettings {
    const next: SoundSettings = { ...readStoredSettings(), ...patch };
    localStorage.setItem(LS_KEY, JSON.stringify(next));
    const effective = getSoundSettings();
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: effective }));
    return effective;
}

export function setSoundMuted(muted: boolean): SoundSettings {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    const effective = getSoundSettings();
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: effective }));
    return effective;
}

export function onSoundSettingsChange(cb: (s: SoundSettings) => void): () => void {
    const handler = (e: Event) => cb((e as CustomEvent<SoundSettings>).detail);
    window.addEventListener(CHANGE_EVENT, handler);
    return () => window.removeEventListener(CHANGE_EVENT, handler);
}
