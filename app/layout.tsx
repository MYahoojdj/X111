import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { AuthModalProvider } from "@/components/auth/auth-modal-provider";
import { BRAND_ASSETS, BRAND_COLOR, BRAND_NAME } from "@/lib/brand";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nex11.vercel.app";
const title = `${BRAND_NAME} — Home to over 30 million players`;
const description = "Game lobby, player profile, and wallet.";
const socialImage = `${BRAND_ASSETS}/social.png`;
const appleIcon = `${BRAND_ASSETS}/apple-touch.png`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  manifest: "/manifest.webmanifest",
  icons: { icon: `${BRAND_ASSETS}/favicon.png`, apple: appleIcon },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: BRAND_NAME },
  openGraph: {
    type: "website",
    title,
    description,
    siteName: BRAND_NAME,
    images: [{ url: socialImage, width: 1200, height: 630, alt: BRAND_NAME }],
  },
  twitter: { card: "summary_large_image", title, description, images: [socialImage] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: BRAND_COLOR,
};

const serviceWorker = process.env.NODE_ENV === "development" ? "/sw.js?dev=1" : "/sw.js";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: `
          window.addEventListener('beforeinstallprompt', function(event) {
            event.preventDefault();
            window.__pwaPrompt = event;
          });
          window.addEventListener('appinstalled', function() {
            window.__pwaPrompt = undefined;
            window.__pwaInstalled = true;
          });
          if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register(${JSON.stringify(serviceWorker)}).catch(function(error) {
              console.warn('Unable to register app service worker', error);
            });
          }
        ` }} />
        <ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange>
          <AuthModalProvider>
            <div className="nex11-app-frame">{children}</div>
          </AuthModalProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
