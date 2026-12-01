"use client";

import { Eye } from "lucide-react";
import { useState } from "react";
import { Modal } from "../admin-modal";

type AuditRecord = Record<string, unknown>;

export function AuditDetailButton({
  title,
  subtitle,
  record,
}: {
  title: string;
  subtitle: string;
  record: AuditRecord;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
        title="View audit details"
      >
        <Eye className="h-4 w-4" />
      </button>

      {open && (
        <Modal title={title} size="lg" onClose={() => setOpen(false)}>
          <p className="mb-4 text-xs text-muted-foreground">{subtitle}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(record).map(([key, value]) => (
              <div key={key} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {formatKey(key)}
                </p>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-foreground">
                  {formatValue(value)}
                </pre>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

function formatKey(value: string) {
  return value.replaceAll("_", " ");
}

function formatValue(value: unknown) {
  if (value === undefined || value === null || value === "") return "-";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}
