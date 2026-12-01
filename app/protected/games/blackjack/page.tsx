import { redirect } from "next/navigation";

export default function BlackjackPage() {
  redirect("/?game=blackjack");
}
