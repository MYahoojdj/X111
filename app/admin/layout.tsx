import { Suspense } from "react";
import AdminShell from "./admin-shell";
import { AdminQueryProvider } from "./admin-query-provider";
import AdminLoading from "./loading";

// Admin pages are request-time dashboards backed by Supabase. Prevent Next.js
// from trying to query the live database while producing a deployment build.
export const dynamic = "force-dynamic";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminQueryProvider>
        <AdminShell>{children}</AdminShell>
      </AdminQueryProvider>
    </Suspense>
  );
}
