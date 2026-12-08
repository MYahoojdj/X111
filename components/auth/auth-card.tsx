import Image from "next/image";
import { BRAND_LOGO, BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { AuthSubmittingOverlay } from "./auth-submitting-overlay";

type AccountView = "signup" | "login";

type AuthCardProps = React.ComponentPropsWithoutRef<"div"> & {
  tabs?: { active: AccountView; select: (view: AccountView) => void };
  heading?: string;
  description?: React.ReactNode;
  loadingTitle?: string;
};

export function AuthCard({ tabs, heading, description, loadingTitle, children, className, ...props }: AuthCardProps) {
  return (
    <div
      {...props}
      className={cn("x111-dialog-panel relative w-full min-w-0 max-w-full overflow-hidden text-white", className)}
    >
      <div className="relative grid h-[66px] place-items-center overflow-hidden bg-[#232c38]">
        <div aria-hidden className="absolute inset-0 bg-[#1c2531] [clip-path:polygon(12%_0,59%_0,18%_100%)]" />
        <div aria-hidden className="absolute inset-0 bg-[#1b2330] [clip-path:polygon(68%_0,100%_0,100%_100%,97%_100%,92%_35%)]" />
        <Image src={BRAND_LOGO} alt={BRAND_NAME} width={330} height={100} unoptimized className="relative h-auto w-[148px]" />
      </div>

      {loadingTitle && <AuthSubmittingOverlay title={loadingTitle} />}
      <div inert={Boolean(loadingTitle)} className="px-4 pb-5 pt-4 min-[360px]:px-5">
        {heading && <h2 className="text-center text-lg font-semibold leading-6">{heading}</h2>}
        {description && <p className="mt-1.5 break-words text-center text-sm leading-5 text-slate-300">{description}</p>}
        {tabs && (
          <nav aria-label="Account access" className="mb-3 grid grid-cols-2 border-b border-[#2b3a50]">
            {(["signup", "login"] as const).map((view) => (
              <button
                key={view}
                type="button"
                aria-current={tabs.active === view ? "true" : undefined}
                onClick={() => {
                  if (tabs.active !== view) tabs.select(view);
                }}
                className={cn(
                  "relative min-h-12 px-2 text-base font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300",
                  tabs.active === view
                    ? "text-[#68a5ff] after:absolute after:inset-x-0 after:bottom-[-1px] after:mx-auto after:h-0.5 after:w-2/5 after:max-w-20 after:rounded-full after:bg-[#0873ff]"
                    : "text-slate-200 hover:text-white",
                )}
              >
                {view === "signup" ? "Register" : "Login"}
              </button>
            ))}
          </nav>
        )}
        {children}
      </div>
    </div>
  );
}
