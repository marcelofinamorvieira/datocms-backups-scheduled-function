# DatoCMS Automatic Environment Backups Service

Backend service for the DatoCMS Automatic Environment Backups plugin.

This repository is now **lambda-full only** with a **single scheduled cron flow** for backups.

## What this service exposes

### 1) Plugin health

- `POST /api/datocms/plugin-health`
- Validates plugin handshake payload and returns service readiness.

### 2) Backup status

- `POST /api/datocms/backup-status`
- Returns scheduler metadata and cadence slots (`daily`, `weekly`, `biweekly`, `monthly`) with:
  - `executionMode: "lambda_cron"`
  - latest backup timestamp
  - next due timestamp

### 3) Backup now (on-demand)

- `POST /api/datocms/backup-now`
- Authenticated per-slot manual trigger (`daily`, `weekly`, `biweekly`, `monthly`).
- Creates the selected backup slot immediately and updates schedule state so that cadence counts as run for the current local day.

### 4) Scheduled backups job

- `GET /api/jobs/scheduled-backups` for Vercel Cron
- `POST /api/jobs/scheduled-backups` for authenticated manual requests
- Authenticated cron-triggered aggregate job.
- Executes all due cadences from plugin schedule configuration.
- Returns `500` with `SCHEDULED_BACKUPS_PARTIAL_FAILURE` if any cadence fails.

## Environment variables

Required:

- `DATOCMS_FULLACCESS_API_TOKEN` (DatoCMS CMA token)
- Vercel: `CRON_SECRET` (used by Vercel Cron and as the plugin shared secret)
- Netlify and Cloudflare: `DATOCMS_BACKUPS_SHARED_SECRET` (used as the plugin shared secret)

## Scheduling

Default cron schedule across targets:

- `5 2 * * *` (daily at 02:05 UTC)

The scheduled job uses plugin-backed cadence configuration and due-date logic.
If a scheduled cadence is missed, the next daily run catches it up before returning
to its anchored cadence.

## Platform targets

Quick deploy links:

- Vercel: https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmarcelofinamorvieira%2Fdatocms-backups-scheduled-function&env=DATOCMS_FULLACCESS_API_TOKEN,CRON_SECRET&project-name=datocms-backups-scheduled-function&repo-name=datocms-backups-scheduled-function
- Netlify: https://app.netlify.com/start/deploy?repository=https://github.com/marcelofinamorvieira/datocms-backups-scheduled-function

### Netlify

- `netlify/functions/scheduledBackups.ts`
- `netlify/functions/plugin-health.ts`
- `netlify/functions/backup-status.ts`
- `netlify/functions/backup-now.ts`
- routing in `netlify.toml`

### Vercel

- API handlers in `api/`
- Set `CRON_SECRET` to the shared secret copied from the plugin. Vercel sends it
  as a Bearer token when invoking the cron endpoint.
- cron configured in `vercel.json`:
  - `/api/jobs/scheduled-backups` at `5 2 * * *`

### Cloudflare Workers

- entrypoint: `cloudflare/worker.ts`
- supports:
  - `POST /api/datocms/plugin-health`
  - `POST /api/datocms/backup-status`
  - `POST /api/datocms/backup-now`
  - `POST /api/jobs/scheduled-backups`
- scheduled hook also runs the unified job at `5 2 * * *`

#### Deploying on Cloudflare Workers

Set both secrets during deploy (these commands prompt for values):

```bash
wrangler secret put DATOCMS_FULLACCESS_API_TOKEN
wrangler secret put DATOCMS_BACKUPS_SHARED_SECRET
```

## Local setup

```bash
npm install
npm test
```

## Notes

- Plugin-facing endpoints require `X-Datocms-Backups-Auth` matching the provider's
  configured shared secret.
- Vercel Cron calls the scheduled endpoint with `GET` and requires
  `Authorization: Bearer <CRON_SECRET>`.
- The service persists schedule metadata on the plugin instance and always records cron executions as `lambda_cron`.
