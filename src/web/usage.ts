import type { Meter, Rating } from "../shared.mts";
export const ratings: Rating[] = ["Happy", "Neutral", "Not happy"];
export function totals(meters: Meter[]) {
  const sum = (key: "input" | "output" | "thinking" | "nano") =>
    meters.reduce((s, m) => s + (m[key] ?? 0), 0);
  const nano = sum("nano"),
    partial = meters.some((m) => m.nano == null);
  const unknown = partial && !meters.some((m) => m.nano != null);
  const usd = unknown ? "" : (nano / 1e9).toFixed(9).replace(/0{1,7}$/, "");
  return {
    input: sum("input"),
    output: sum("output"),
    thinking: sum("thinking"),
    tokens: sum("input") + sum("output") + sum("thinking"),
    usd,
    costStatus: unknown ? "unknown" : partial ? "partial" : "complete",
    cost: unknown ? "Unknown" : (partial ? "Partial · " : "") + "$" + usd,
  };
}
