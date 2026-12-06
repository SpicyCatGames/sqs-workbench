# AWS Workbench

A **browser-only** web console for managing AWS services (SQS queues, SNS topics, subscriptions, SMS, S3 buckets,
DynamoDB tables, Secrets Manager, Lambda functions, EC2 instances, ECS clusters, ECR repositories, CodePipeline pipelines,
CodeBuild projects, CodeDeploy applications and IAM identities) on local emulators or real AWS. There is no backend: the app
talks to the AWS HTTP APIs directly from your browser, so it can be hosted as plain static files anywhere.

The S3 console covers the full object workflow: bucket CRUD, folder navigation, uploads with progress (multipart for
large files), downloads, copy/rename, delete (single and batch), object preview, object tags and ACLs, object
versioning, bucket properties (versioning, encryption, tags) and permissions (access policy, CORS, block public access).

The Lambda console covers the function lifecycle: create functions from inline code (packaged to a .zip in the
browser), uploaded .zip files or S3 packages, deploy code updates, invoke tests with JSON events (RequestResponse /
Event / DryRun), edit configuration and environment variables, manage event source mappings, resource-based
permissions, published versions and aliases, and tags.

The EC2 console covers instances (list, launch, start/stop/reboot/terminate, details, security groups, networking,
storage and tags), security groups (create, rules, tags), key pairs, AMIs and EBS volumes.

The ECS console covers clusters (create, delete, services, tasks, container instances, tags), services (create,
update desired count and task definition, delete, deployments, events, tasks, tags), task definitions (register new
revisions with container definitions, deregister) and running/stopping standalone tasks.

The ECR console covers private repositories (create, delete, tag immutability, scan on push, encryption, tags), images
(browse, filter tagged/untagged, view manifests, delete, run and review vulnerability scans), repository lifecycle
policies and repository permissions. Task definitions can pick a container image straight from ECR.

The CodePipeline console covers pipelines (create with a stage/action editor, edit the definition as JSON, delete,
tags), the live stage graph with action status and messages, manual approvals (approve/reject with a comment), stage
transition enable/disable, failed-stage retries, starting and stopping executions, and execution history with per-stage
action details. Pipeline actions can be wired to the CodeBuild projects and CodeDeploy applications in the account.

The CodeBuild console covers build projects (create and edit source, buildspec, environment, environment variables,
artifacts, service role, timeouts and tags) and builds (start with a buildspec override, source version and variable
overrides, stop, retry, build history and per-phase status with context messages).

The CodeDeploy console covers applications (EC2/on-premises, Lambda and ECS compute platforms), deployment groups
(configuration, tags filters, Auto Scaling groups, ECS services and load balancer pairs, rollback), deployments
(S3, GitHub and inline AppSpec revisions, status, stop, targets and lifecycle events) and custom deployment
configurations with minimum healthy hosts or canary/linear traffic routing.

The IAM console covers the dashboard (identity counts, sign-in link, security status, credential report download),
users (create, group memberships, managed and inline policies, access keys with one-time secret display, console
passwords, MFA devices, tags), user groups (members, managed and inline policies, tags), roles (create with a
trusted-service or custom trust policy, permissions, trust relationships, instance profiles, tags), customer and
AWS managed policies (JSON editor with templates, versions with default promotion, attached entities, tags) and
account settings (alias, password policy).

## Build

```bash
cd frontend
npm install
npm run build
```

This outputs the entire app as plain static files in `frontend/dist/` — `index.html` plus hashed assets. The app uses
hash-based routing, so deep links and refreshes work on any static host without rewrite rules.

## Run the static build

Serve `frontend/dist` with the bundled zero-dependency server:

```bash
node scripts/serve-static.mjs
# -> http://localhost:8080
```

Options:

```bash
node scripts/serve-static.mjs 3000        # serve on a specific port
node scripts/serve-static.mjs 8080 dist   # custom port and directory
PORT=8080 node scripts/serve-static.mjs
```

Open the printed URL, then click the **Settings** gear in the top right and point the app at your AWS endpoint
(default: `http://localhost:4566`).

### Stopping / restarting the server

The server runs in the foreground, so press **`Ctrl+C`** in the terminal where it's running to stop it. Run the
`node scripts/serve-static.mjs` command again to restart it.

If the terminal is gone and the server is still running, kill it by port instead (bash on Windows):

```bash
netstat -ano | grep 8080          # find the PID listening on 8080
kill $(netstat -ano | grep 8080 | awk '{print $5}')  # or on Windows: taskkill //PID <pid> //F
```

> Note: the server does not watch the build directory — after rebuilding, restart it to pick up the new assets.

Any other static file server works too (e.g. `npx serve dist`), since the build uses relative asset paths and hash
routing.

## Using fakecloud (or any emulator without CORS support)

Emulators that don't send CORS headers (e.g. **fakecloud**) can't be called directly from the browser — the browser blocks the response even though the emulator works fine from the CLI. Point the app at one of the built-in proxies instead:

**Option 1 — Vite dev server (recommended for development)**

1. Start fakecloud on `http://localhost:4566`.
2. Run the dev server: `cd frontend && npm run dev`.
3. In the app's **Settings**, set the "AWS endpoint URL" to `http://localhost:3000/aws`.

The dev server forwards `/aws/*` to the emulator and adds the CORS headers the browser needs. If your emulator isn't on port 4566, set `FAKECLOUD_ENDPOINT` before starting the dev server (e.g. `FAKECLOUD_ENDPOINT=http://localhost:5000 npm run dev`).

**Option 2 — Standalone CORS bridge (works with the static build too)**

1. Start fakecloud on `http://localhost:4566`.
2. Run the bridge: `cd frontend && npm run cors-proxy` (forwards `http://localhost:4567` → `http://localhost:4566`).
3. In the app's **Settings**, set the "AWS endpoint URL" to `http://localhost:4567`.

Customize the bridge with `TARGET` / `PORT` env vars: `TARGET=http://localhost:5000 PORT=4567 node scripts/cors-proxy.mjs`.

## Development

```bash
cd frontend
npm install
npm run dev
# dev server on http://localhost:3000 with hot reload
```

If your emulator doesn't support CORS (e.g. fakecloud), the dev server proxies `/aws/*` to it — see [Using fakecloud](#using-fakecloud-or-any-emulator-without-cors-support).

## Project layout

```
frontend/                 React + TypeScript + Vite app (the entire product)
frontend/dist/            Static build output — host this anywhere
scripts/serve-static.mjs  Tiny zero-dependency static file server for frontend/dist
scripts/cors-proxy.mjs    Optional CORS bridge for emulators without CORS support
docker-compose.yml        Local emulator + optional CORS bridge for local testing
```
