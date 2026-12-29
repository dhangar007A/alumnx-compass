import { createApp } from "./app.mts";
const app = await createApp();
const address = await app.listen({
  port: Number(process.env.PORT || 4173),
  host: process.env.HOST || "127.0.0.1",
});
console.log("Alumnx Compass running at", address);
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, async () => {
    await app.close();
    process.exit(0);
  });
