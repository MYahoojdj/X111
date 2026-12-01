"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Copy, Check, Users } from "lucide-react";
import { PanelHeader } from "./panel-header";

interface InvitePanelProps {
  onBack: () => void;
  referralCode?: string;
  recentReferrals?: Array<{
    totalEarned: string;
    status: string;
    createdAt: string;
  }>;
}

export function InvitePanel({ onBack, referralCode, recentReferrals = [] }: InvitePanelProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copyCode() {
    if (!referralCode) return;
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-[#101925] font-bp-ui">
      <PanelHeader title="Invite friends" onBack={onBack} icon={<Users size={21} />} />

      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3.5 py-4">
        <section className="rounded-xl border border-[#38618e] bg-gradient-to-br from-[#1e4378] to-[#15263d] p-4">
          <div className="mb-3 flex items-center gap-3">
            <Image src="/brand/promotions/promo-icon-referral.png" width={48} height={48} alt="" className="size-12 shrink-0 object-contain" />
            <div>
              <h3 className="font-semibold text-white">Your referral code</h3>
              <p className="mt-0.5 text-xs text-slate-300">Share your code when friends sign up.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-blue-300/25 bg-[#102039] p-1.5 pl-3">
            <p className="min-w-0 flex-1 break-all font-bp-mono text-base font-bold tracking-[0.08em] text-white">{referralCode ?? "Unavailable"}</p>
            <button type="button" onClick={copyCode} disabled={!referralCode} className="x111-primary flex min-h-10 shrink-0 items-center gap-1.5 px-2.5 text-sm font-medium disabled:opacity-50">
              {copyStatus === "copied" ? <Check size={16} /> : <Copy size={16} />}
              {copyStatus === "copied" ? "Copied" : "Copy code"}
            </button>
          </div>
          {copyStatus === "failed" && <p role="status" className="mt-2 text-xs text-amber-200">Copy failed. Select the referral code to copy it manually.</p>}
        </section>

        <Link href="/protected/invite" className="x111-secondary flex min-h-11 items-center justify-between px-3 text-sm font-medium">
          Open invite page <ChevronRight size={17} />
        </Link>

        <section aria-labelledby="recent-referrals">
          <h3 id="recent-referrals" className="mb-2 text-sm font-semibold">Recent referrals</h3>
          {recentReferrals.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#3a4b61] p-4 text-center text-sm text-slate-400">No referrals yet.</p>
          ) : (
            <ul className="divide-y divide-[#2a3b52] overflow-hidden rounded-lg border border-[#2a3b52] bg-[#151f2e]">
              {recentReferrals.map((item, index) => (
                <li key={item.createdAt + "-" + index} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <Users size={17} className="shrink-0 text-blue-400" />
                    <div>
                      <p className="font-medium text-white">Referral</p>
                      <p className="text-xs text-slate-400">{new Date(item.createdAt).toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums text-sky-200">{Number(item.totalEarned).toLocaleString("en-PK")}</p>
                    <p className="text-xs capitalize text-slate-400">{item.status}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
