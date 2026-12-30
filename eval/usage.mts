import { geminiSettings } from "../src/server/gemini.mts";
import { z } from "zod";

const config = geminiSettings();
if (!config?.baseUrl) {
  console.error(
    "Set a managed Gemini gateway and dedicated key to check usage.",
  );
  process.exitCode = 1;
} else {
  try {
    const response = await fetch(config.baseUrl + "/v1/usage", {
      headers: { Authorization: "Bearer " + config.apiKey },
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw Error();
    // Only print these numeric fields. The provider also returns account details.
    const usd = z.number().nonnegative();
    const result = z
      .object({
        budget_usd: usd,
        spent_usd: usd,
        remaining_usd: z.number(),
        requests: z.number().int().nonnegative(),
      })
      .parse(await response.json());
    console.log(result);
  } catch {
    console.error(
      "Could not verify the gateway balance. Check the server settings.",
    );
    process.exitCode = 1;
  }
}
