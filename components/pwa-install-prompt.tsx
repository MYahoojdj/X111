"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Download, X } from "lucide-react";
import { BRAND_NAME, BRAND_ASSETS, INSTALL_APP_EVENT } from "@/lib/brand";

type DeferredPrompt = Event & {
  prompt: () => Promise<void> | void;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __pwaPrompt?: DeferredPrompt;
    __pwaInstalled?: boolean;
  }
}

function isInstalled() {
  return window.__pwaInstalled ||
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function PWAInstallPrompt() {
  const [hidden, setHidden] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const busy = useRef(false);
  const helpRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setInstalled(Boolean(isInstalled()));
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    try { setHidden(sessionStorage.getItem("x111:install-banner-dismissed") === "1"); } catch {}

    const displayMode = window.matchMedia("(display-mode: standalone)");
    const syncInstalled = () => {
      const next = Boolean(isInstalled());
      setInstalled(next);
      if (next) helpRef.current?.close();
    };
    window.addEventListener("appinstalled", syncInstalled);
    displayMode.addEventListener("change", syncInstalled);
    return () => {
      window.removeEventListener("appinstalled", syncInstalled);
      displayMode.removeEventListener("change", syncInstalled);
    };
  }, []);

  async function install() {
    if (isInstalled() || busy.current) return;

    const prompt = window.__pwaPrompt;
    if (!prompt) {
      if (!helpRef.current?.open) helpRef.current?.showModal();
      return;
    }

    busy.current = true;
    window.__pwaPrompt = undefined;
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") setInstalled(true);
    } catch {
      if (!isInstalled() && !helpRef.current?.open) helpRef.current?.showModal();
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    window.addEventListener(INSTALL_APP_EVENT, install);
    return () => window.removeEventListener(INSTALL_APP_EVENT, install);
  }, []);

  return (
    <>
      {!hidden && !installed && (
        <div className="flex items-center gap-1.5 border-b border-white/5 bg-[#080e17] px-2 py-1">
          <button
            type="button"
            onClick={() => {
              setHidden(true);
              try { sessionStorage.setItem("x111:install-banner-dismissed", "1"); } catch {}
            }}
            aria-label="Dismiss app banner"
            className="grid h-7 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X size={17} />
          </button>
          <Image src={`${BRAND_ASSETS}/app-192.png`} alt="" width={28} height={28} className="rounded-md" />
          <span className="min-w-0 flex-1 text-sm font-semibold text-slate-100">{BRAND_NAME} app</span>
          <button onClick={() => void install()} type="button" className="x111-primary flex min-h-7 items-center gap-1.5 px-2 text-xs font-semibold">
            <Download size={14} /> Download app
          </button>
        </div>
      )}
      <dialog ref={helpRef} aria-labelledby="install-app-title" className="x111-dialog-panel m-auto w-[min(24rem,calc(100%-2rem))] p-0 backdrop:bg-[#030812]/70 backdrop:backdrop-blur-[5px]" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="x111-dialog-header">
          <h2 id="install-app-title" className="text-base font-semibold text-white">Install {BRAND_NAME}</h2>
          <form method="dialog"><button aria-label="Close install instructions" className="x111-dialog-close"><X size={17} aria-hidden /></button></form>
        </div>
        <p className="p-4 text-sm leading-relaxed text-slate-300">
          {ios
            ? <>Open this page in Safari, tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong> and tap <strong>Add</strong>.</>
            : <>Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. If the option is missing, open this page in Chrome or Edge.</>}
        </p>
      </dialog>
    </>
  );
}
