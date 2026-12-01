import { redirect } from "next/navigation";
import { FLIGHT_DECK, gameLobbyHref } from "@/lib/games-catalogue";

export default function FlightDeckPage() {
  redirect(gameLobbyHref(FLIGHT_DECK.slug));
}
