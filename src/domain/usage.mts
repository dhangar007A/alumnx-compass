export function medianDuration(turns: { duration?: number }[]) {
  const values = turns
    .flatMap(({ duration }) => (duration == null ? [] : [duration]))
    .sort((a, b) => a - b);
  if (!values.length) return undefined;
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

/** Standard text requests through generateContent. Prices in USD per million tokens. */
export type Rates = {
  model: string;
  revision: string;
  input: number;
  output: number;
  cache?: number;
};
export type Usage = {
  promptTokenCount: number;
  candidatesTokenCount: number;
  cachedContentTokenCount?: number;
  thoughtsTokenCount?: number;
  toolUsePromptTokenCount?: number;
  totalTokenCount?: number;
};

export function estimateNanoUSD(model: string, u: Usage | undefined, r: Rates) {
  if (!u || r.model !== model) return null;
  const {
    promptTokenCount: input,
    candidatesTokenCount: output,
    cachedContentTokenCount: cache = 0,
    thoughtsTokenCount: thinking = 0,
    toolUsePromptTokenCount: extra = 0,
  } = u;
  // Tool calls are executed by the app. A new provider billing path requires a separate tariff.
  if (extra !== 0 || cache > input || (cache && r.cache == null)) return null;
  if (
    ![input, output, cache, thinking].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  )
    return null;
  if (
    u.totalTokenCount != null &&
    u.totalTokenCount !== input + output + thinking
  )
    return null;
  if (
    ![r.input, r.output, r.cache ?? 0].every(
      (n) => Number.isFinite(n) && n >= 0,
    )
  )
    return null;
  const nano = Math.round(
    1000 *
      ((input - cache) * r.input +
        cache * (r.cache ?? 0) +
        (output + thinking) * r.output),
  );
  return Number.isSafeInteger(nano) ? nano : null;
}
