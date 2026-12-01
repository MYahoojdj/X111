import postgres from "postgres";
import envPkg from "@next/env";
envPkg.loadEnvConfig(process.cwd());
const sql = postgres(process.env.DB_URL, { prepare: false, max: 1, connect_timeout: 20 });
try {
  const rows = await sql`
    SELECT r.id, r.created_at, r.status, r.multiplier, r.is_win_round,
      r.outcome->>'sequenceStartsAt' AS sequence_start,
      r.outcome->>'sequenceKey' AS sequence_key,
      r.outcome->>'settlementOnly' AS settlement_only,
      (SELECT json_agg(json_build_object('amount', b.amount, 'payout', b.payout, 'profit', b.profit, 'status', b.status)) FROM bets b WHERE b.round_id = r.id) AS bets,
      (SELECT json_agg(json_build_object('description', t.description, 'amount', t.amount, 'balance_after', t.balance_after)) FROM transactions t WHERE t.reference_id = r.id) AS ledger
    FROM game_rounds r
    WHERE r.game_type = 'skyrise' AND r.outcome->>'variant' = 'aviator'
    ORDER BY r.created_at DESC LIMIT 6
  `;
  console.log(JSON.stringify(rows, null, 2));
} finally { await sql.end(); }
