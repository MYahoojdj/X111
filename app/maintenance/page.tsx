import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isMaintenanceMode } from "@/lib/maintenance";
import MaintenanceScreen from "@/app/protected/loading";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Rendered by proxy.ts via rewrite (the URL never changes) for everyone but a
// superadmin while maintenance mode is on. Visited directly with the flag off,
// it just sends the visitor home rather than showing a spinner forever.
export default async function MaintenancePage() {
  if (!(await isMaintenanceMode())) redirect("/");
  return <MaintenanceScreen />;
}
