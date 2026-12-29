import { defineConfig } from "@playwright/test";
export default defineConfig({
  webServer: {
    command: "npm start",
    url: "http://127.0.0.1:4199/",
    env: {
      PORT: "4199",
      HOST: "127.0.0.1",
      COMPASS_TEST: "1",
      NODE_ENV: "test",
      GEMINI_API_KEY: "",
      DATABASE_URL: "",
    },
    timeout: 45000,
  },
  use: { baseURL: "http://127.0.0.1:4199" },
});
