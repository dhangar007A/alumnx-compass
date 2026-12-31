// Reserve attempts before contacting Gemini. Counters are intentionally independent
// of chat retention and store neither owner IDs nor message text.
export type Reserve = (stage: "Knowledge" | "Sentiment") => Promise<boolean>;
type Run = (sql: string, params?: unknown[]) => Promise<unknown[]>;

export async function createAllowance(
  run: Run,
  configured = process.env.COMPASS_AI_DAILY_CALLS,
) {
  const limit = Number(configured?.trim() || "100");
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 1000000)
    throw Error("Invalid COMPASS_AI_DAILY_CALLS");
  await run(
    "CREATE TABLE IF NOT EXISTS compass_calls(day date PRIMARY KEY, total integer NOT NULL, sentiment integer NOT NULL)",
  );
  const guests = new Map<string, number[]>();
  const reserveFor =
    (guest: string): Reserve =>
    async (stage) => {
      const sentiment = stage === "Sentiment";
      if (!limit || (sentiment && limit < 5)) return false;
      const now = Date.now();
      for (const [key, times] of guests)
        if (times[times.length - 1] <= now - 60000) guests.delete(key);
      const recent = (guests.get(guest) ?? []).filter((t) => t > now - 60000);
      if (recent.length >= (sentiment ? 4 : 6)) return false;
      recent.push(now);
      guests.set(guest, recent);
      try {
        const rows = await run(
          `INSERT INTO compass_calls(day,total,sentiment)
      VALUES ((now() AT TIME ZONE 'UTC')::date,1,$1)
      ON CONFLICT(day) DO UPDATE SET total=compass_calls.total+1,
      sentiment=compass_calls.sentiment+EXCLUDED.sentiment
      WHERE compass_calls.total < $2 AND
      (EXCLUDED.sentiment=0 OR (compass_calls.sentiment<$3 AND compass_calls.total<$4))
      RETURNING total`,
          [
            Number(sentiment),
            limit,
            Math.floor(limit / 5),
            Math.floor(limit * 0.8),
          ],
        );
        return rows.length === 1;
      } catch {
        // A failed reservation must never turn into an unmetered provider call.
        return false;
      }
    };
  return Object.assign(reserveFor, { limit });
}
