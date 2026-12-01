import type {
  DepositFilter,
  DepositPaymentClass,
  getAdminDepositsPage,
} from "@/lib/actions/admin";
import { PaymentMethodLogo, paymentMethodLabel } from "@/components/payment-method-logo";
import { UserIdentity } from "../user-identity";
import {
  ListNav,
  ListResults,
  ListToolbar,
  UrlEmptyList,
  UrlFilterPills,
  UrlPagination,
  UrlSearch,
} from "../list-controls";
import { LIST_PAGE_SIZES } from "../list-params";
import {
  CARD,
  CARD_GRID,
  DateCell,
  PanelNote,
  TABLE_CARD,
  TD,
  TH,
  TR,
  fmtDateTime,
} from "../table-parts";
import {
  DepositActionButtons,
  DepositClassToggle,
  DepositProofButton,
  DepositReviewProvider,
} from "./deposit-proof-button";
import { getCryptoQuote } from "@/lib/crypto-deposits";
import { isPaymentGateway } from "@/lib/manual-payments";

type DepositsPage = Awaited<ReturnType<typeof getAdminDepositsPage>>;
type DepositRow = DepositsPage["rows"][number];

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-sky-500/20 text-sky-400",
  confirmed: "bg-green-500/20 text-green-400",
  cancelled: "bg-red-500/20 text-red-400",
  failed: "bg-red-500/20 text-red-400",
};

function money(value: string) {
  return Number(value).toLocaleString("en-PK", { maximumFractionDigits: 2 });
}

function StatusChip({ status }: { status: string }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
        STATUS_COLORS[status] ?? "bg-secondary text-muted-foreground"
      }`}
    >
      {status}
    </span>
  );
}

function paymentClassOf(metadata: unknown): DepositPaymentClass {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    if ((metadata as Record<string, unknown>).payment_class === "promotion") return "promotion";
  }
  return "actual";
}

function ClassificationChip({ metadata }: { metadata: unknown }) {
  const value = paymentClassOf(metadata);
  return (
    <span className={`mt-1 block w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[9px] font-semibold ${value === "promotion" ? "bg-amber-500/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300"}`}>
      {value === "promotion" ? "Promotion / fake" : "Actual"}
    </span>
  );
}

/** Which of our accounts the player paid into. */
function PayTo({ d }: { d: DepositRow }) {
  const label = isPaymentGateway(d.gateway) ? paymentMethodLabel(d.gateway) : "Legacy payment";
  return (
    <div className="flex min-w-0 items-center gap-2">
      {d.gateway && <PaymentMethodLogo gateway={d.gateway} label={label} size={24} />}
      <div className="min-w-0 leading-tight">
        <p className="truncate text-[13px]" title={d.account_label ?? undefined}>
          {d.account_label ?? "—"}
        </p>
        {d.gateway && <p className="text-[11px] text-muted-foreground">{label}</p>}
      </div>
    </div>
  );
}

function hasPaymentEvidence(d: DepositRow) {
  return isPaymentGateway(d.gateway) && (Boolean(d.proof_url) || Boolean(getCryptoQuote(d.metadata)));
}

function Proof({ d }: { d: DepositRow }) {
  return hasPaymentEvidence(d) ? <DepositProofButton deposit={d} /> : (
    <span className="text-[11px] text-muted-foreground">{d.gateway_ref ?? "—"}</span>
  );
}

function Actions({ d, confirmedTab }: { d: DepositRow; confirmedTab: boolean }) {
  if (confirmedTab && d.status === "confirmed") {
    return <DepositClassToggle depositId={d.id} value={paymentClassOf(d.metadata)} />;
  }
  if (d.status !== "pending") return null;
  if (!hasPaymentEvidence(d)) {
    return <span className="text-xs text-amber-300">Reconcile with original provider</span>;
  }
  return <DepositActionButtons depositId={d.id} />;
}

function DepositCard({ d, confirmedTab }: { d: DepositRow; confirmedTab: boolean }) {
  return (
    <article className={CARD}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <UserIdentity user={{ ...d, id: d.user_id }} size={32} showEmail={false} />
        </div>
        <span className="shrink-0 text-right font-mono text-base font-bold">
          {money(d.amount)}
          <span className="ml-1 text-[10px] font-normal text-muted-foreground">{d.currency}</span>
        </span>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-background/40 px-3 py-2">
        <PayTo d={d} />
        <div className="shrink-0">
          <StatusChip status={d.status} />
          {d.status === "confirmed" && <ClassificationChip metadata={d.metadata} />}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{fmtDateTime(d.created_at)}</span>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Proof d={d} />
          <Actions d={d} confirmedTab={confirmedTab} />
        </div>
      </div>
    </article>
  );
}

export function DepositsPanel({
  data,
  narrowed,
  status,
}: {
  data: DepositsPage;
  narrowed: boolean;
  status?: DepositFilter;
}) {
  const { rows, counts } = data;
  const confirmedTab = status === "confirmed";
  const proofDeposits = rows.filter(hasPaymentEvidence);

  return (
    <DepositReviewProvider deposits={proofDeposits}>
    <ListNav>
      <PanelNote>
        Match the screenshot and transaction reference to the receiving account’s statement before approving a local deposit.
      </PanelNote>

      {confirmedTab && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Total confirmed payments", data.confirmedSummary.amounts.total, "text-sky-300"],
            ["Actual payments", data.confirmedSummary.amounts.actual, "text-emerald-300"],
            ["Promotion / fake payments", data.confirmedSummary.amounts.promotion, "text-amber-300"],
          ].map(([label, amount, color]) => (
            <div key={label} className="rounded-2xl border border-border/70 bg-card/80 px-4 py-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={`mt-1 text-xl font-bold tabular-nums ${color}`}>PKR {money(amount)}</p>
            </div>
          ))}
        </div>
      )}

      <ListToolbar
        search={<UrlSearch label="Search deposits" placeholder="Player, phone, TID, reference or amount" />}
        filters={
          <div className="flex flex-col gap-2 xl:flex-row">
            <UrlFilterPills
              param="status"
              label="Filter deposits"
              clearParams={["class"]}
              options={[
                { key: "", label: "All", count: counts.all },
                { key: "pending", label: "Pending", count: counts.pending },
                { key: "confirmed", label: "Confirmed", count: counts.confirmed },
                { key: "declined", label: "Declined", count: counts.declined },
              ]}
            />
            {confirmedTab && (
              <UrlFilterPills
                param="class"
                label="Filter confirmed payment classification"
                options={[
                  { key: "", label: "Total", count: data.confirmedSummary.counts.total },
                  { key: "actual", label: "Actual", count: data.confirmedSummary.counts.actual },
                  { key: "promotion", label: "Promotion / fake", count: data.confirmedSummary.counts.promotion },
                ]}
              />
            )}
          </div>
        }
      />

      <ListResults>
        {rows.length === 0 ? (
          <UrlEmptyList
            narrowed={narrowed}
            message={narrowed ? "No deposits match these filters." : "No deposits yet."}
          />
        ) : (
          <>
            {/* Phones and tablets: cards, two across once there's room. */}
            <div className={CARD_GRID}>
              {rows.map((d) => (
                <DepositCard key={d.id} d={d} confirmedTab={confirmedTab} />
              ))}
            </div>

            {/* Wide screens: the table. */}
            <div className={TABLE_CARD}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/60">
                      <th className={`${TH} text-left`}>User</th>
                      <th className={`${TH} text-right`}>Amount</th>
                      <th className={`${TH} text-left`}>Pay to</th>
                      <th className={`${TH} text-left`}>Status</th>
                      <th className={`${TH} text-left`}>Proof</th>
                      <th className={`${TH} text-left`}>Date</th>
                      <th className={`${TH} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((d) => (
                      <tr key={d.id} className={TR}>
                        <td className={TD}>
                          <div className="max-w-[220px]">
                            <UserIdentity user={{ ...d, id: d.user_id }} size={28} />
                          </div>
                        </td>
                        <td className={`${TD} whitespace-nowrap text-right font-mono font-semibold`}>
                          {money(d.amount)}
                          <span className="ml-1 text-[10px] font-normal text-muted-foreground">{d.currency}</span>
                        </td>
                        <td className={TD}>
                          <div className="max-w-[180px]">
                            <PayTo d={d} />
                          </div>
                        </td>
                        <td className={TD}>
                          <StatusChip status={d.status} />
                          {d.status === "confirmed" && <ClassificationChip metadata={d.metadata} />}
                        </td>
                        <td className={TD}>
                          <Proof d={d} />
                        </td>
                        <td className={TD}>
                          <DateCell value={d.created_at} />
                        </td>
                        <td className={TD}>
                          <div className="flex items-center justify-end gap-1.5">
                            <Actions d={d} confirmedTab={confirmedTab} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </ListResults>

      {rows.length > 0 && (
        <UrlPagination
          page={data.page}
          pageCount={data.totalPages}
          pageSize={data.pageSize}
          total={data.total}
          overall={narrowed ? (confirmedTab ? counts.confirmed : counts.all) : null}
          sizes={LIST_PAGE_SIZES}
        />
      )}
    </ListNav>
    </DepositReviewProvider>
  );
}
