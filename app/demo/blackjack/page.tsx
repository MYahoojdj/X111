import { permanentRedirect } from "next/navigation";

export default function RetiredBlackjackDemoPage() {
  permanentRedirect("/?game=blackjack");
}
