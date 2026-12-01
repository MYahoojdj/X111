import { redirect } from "next/navigation";
import { gameLobbyHref, X111_FLY } from "@/lib/games-catalogue";

export default function X111FlyPage() {
  redirect(gameLobbyHref(X111_FLY.slug));
}
