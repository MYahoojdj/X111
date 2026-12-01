import { redirect } from "next/navigation";
import { gameLobbyHref, X111_FLY } from "@/lib/games-catalogue";

export default function NexFlightPage() {
  redirect(gameLobbyHref(X111_FLY.slug));
}
