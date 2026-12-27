# Blackjack frontend integration

The Blackjack room expects the following tenant-scoped API endpoints.

- `GET /{tenantId}/v1/games/blackjack` returns the current wallet and latest public hand.
- `POST /{tenantId}/v1/games/blackjack` accepts a deal or hand action.

Deal requests contain `action: "deal"`, `amount` and `requestId`. Hand actions contain `action: "hit" | "stand" | "double"`, `roundId`, `version` and `requestId`. The request ID is also sent as the idempotency key. Retrying an interrupted request must return the original result.

Both endpoints return the standard API envelope with a `data` object containing `balance` as a decimal string, `locked` as a boolean and `round` as null or a public hand. The hand contains `id`, `version`, `phase` (playing or complete), `player` and `dealer` arrays of `{ rank, suit, value }` cards, `stake`, `payout` and `message`. Only the dealer's visible card is returned during play. A stale version should return HTTP 409 so the room can refresh.

The server must provide the game outcomes and wallet settlement. The FE does not generate cards or settle money locally. The endpoint is required before real hands can be played.
