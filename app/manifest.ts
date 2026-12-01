import type { MetadataRoute } from "next";
import { BRAND_ASSETS, BRAND_COLOR, BRAND_NAME } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: BRAND_NAME,
    short_name: BRAND_NAME,
    description: "Game lobby, player profile, and wallet.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BRAND_COLOR,
    theme_color: BRAND_COLOR,
    orientation: "portrait",
    categories: ["games", "entertainment"],
    icons: [
      { src: `${BRAND_ASSETS}/app-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BRAND_ASSETS}/app-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${BRAND_ASSETS}/app-maskable.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
