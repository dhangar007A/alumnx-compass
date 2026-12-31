# Running Compass on a host

Use a single Node.js 22.x service (22.12 or later) behind HTTPS and a durable PostgreSQL database. The server uses process-local locks, a shared provider rate limit and a child process for document parsing. Run a single replica. Configure database backups before exposing the service.

## Prepare a release

1. Record the deployed revision and database backup. Keep the previous build available for rollback.
2. Use `npm ci --include=dev` and `npm run verify` on the proposed revision. Run `npm run test:ui` on a machine with Chrome. All three commands can run without service credentials.
3. On the host, build with `npm ci --include=dev && npm run build`. Keep the server and domain sources, runtime dependencies and `dist` together. Keep personal files, the development database and `.env` off the server.
4. Inject `DATABASE_URL` and the assigned `PORT`. The database role must be able to create the initial tables and indexes. Configure TLS per the database provider. Omit `COMPASS_TEST`. The bundled index works without local files.
5. Configure optional integrations following the [setup guide](../README.md). Use server secrets. Set spending controls at the provider before enabling public access. Leave `STAFF_TOKEN` unset to disable the cross-session view.
6. Start with `npm run start:hosted`. Route the health check to `/api/health`. The process rejects incomplete configuration before serving. A successful health check verifies database access only.

## Optional Render preview

The [Blueprint](../render.yaml) defines one free web service and one free PostgreSQL instance in Singapore with external database access disabled. Keep automatic sync off while reviewing releases. The application reads the database connection from the internal service reference. Supply the approved managed gateway key under `GEMINI_PROJECT_KEY`, its HTTPS origin under `GEMINI_BASE_URL` and the personal portal URL under `ALUMNX_MCP_URL` through Render's secret settings. Keep these values out of version control.

Review the plan and existing resource limits before applying it. [Render's free tier](https://render.com/docs/free) currently spins down idle web services after 15 minutes and expires free databases after 30 days. This configuration is for a short preview. Use persistent hosting with backups for a long-running service.

## Check the running release

Run `npm run check:release -- https://your-service.example <commit-sha>` with the deployed origin and the expected Git commit hash. For Render, the service reads [RENDER_GIT_COMMIT](https://render.com/docs/environment-variables) and reports the first 12 hexadecimal characters in the health response. A missing or different revision fails the comparison. Omit the hash for a connectivity check on other hosts.

The probe checks database health, the page and its entry script, then verifies an empty fresh session and cookie attributes. It makes no model calls, portal calls or chat writes. Keep the previous build available. Automatic deploys are disabled in the blueprint.

Review `COMPASS_AI_DAILY_CALLS` before rollout. The default of 100 reservations per UTC day is an application setting. Confirm the actual provider balance separately. The database role needs permission to create the aggregate table `compass_calls`. Deleting a conversation does not reset this counter.

- Open the HTTPS URL in two independent browser sessions. Ask about program fees in one, reload, and confirm the other session has no access. Verify the first conversation survives a process restart.
- Confirm `/.env` and `/private/knowledge.json` return 404 and unauthenticated `/api/staff` returns 403.
- Check a supported question, an unsupported policy and a follow-up. When Gemini is enabled, inspect the source and usage of a generated response. Use synthetic data on shared gateways.
- With the job provider configured, try a keyword and a reviewed fictional resume. Verify filtering, the original link and a bookmark. Remove the test chat afterwards.
- Check that an explicit rating replaces an estimate and the analytics export excludes messages and profile fields.

## Roll back

If health, ownership, uploads or provider checks regress, restrict access, restore the previous build and its compatible configuration, and repeat the checks. Preserve the database. Restore a backup only after assessing newer writes and confirming a database rollback is necessary.
