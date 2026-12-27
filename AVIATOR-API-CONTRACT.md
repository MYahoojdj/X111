# Aviator Flight Deck settlement

The separate Aviator room uses the X111 Flight Deck display clock. It makes no game API calls while boarding or flying. A wagered round sends a settlement after the flight ends.

The FE expects `POST /{tenantId}/v1/games/aviator/settle` with an idempotency key of `aviator-{round}` and a body matching the following shape.

```json
{
  "round": 123,
  "bets": [
    { "slot": 0, "stake": 25, "target": null, "cashedOutAt": 1.42 }
  ]
}
```

The response uses the existing API envelope with `data.balance` as a number and `data.bets` as an array of records containing `id`, `round`, `slot`, `stake`, `target`, `multiplier`, and `payout`.

The backend needs to implement this separate game and match the X111 Flight Deck round schedule. The FE's clock and reported cash-outs are display and submission data. The backend must determine and validate the settlement and return the resulting wallet balance. Repeated submissions for the same round must return the same receipt.

The current BE catalogue and routes do not include this endpoint. The FE card is marked Preview until the backend integration is available.
