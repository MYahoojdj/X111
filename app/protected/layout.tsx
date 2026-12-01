import { ToastProvider } from "@/components/ui/toast-provider";
import { QueryProvider } from "@/components/query-provider";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <QueryProvider>
      <ToastProvider>
        <div className="x111-player-layout relative flex min-h-screen bg-bp-bg">
          <div className="w-full" style={{ minHeight: "100dvh" }}>
            {children}
          </div>
        </div>
      </ToastProvider>
    </QueryProvider>
  );
}
