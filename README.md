# AWS Workbench

A **browser-only** web console for managing AWS services (SQS queues, SNS topics, subscriptions, SMS, S3 buckets,
DynamoDB tables, Secrets Manager, Lambda functions, EC2 instances, ECS clusters, ECR repositories, CodePipeline pipelines,
CodeBuild projects, CodeDeploy applications and IAM identities) on local emulators or real AWS. There is no backend: the app
talks to the AWS HTTP APIs directly from your browser, so it can be hosted as plain static files anywhere.

# Screenshots

| <a href="screenshots/screenshot_ec2.jpg"><img src="screenshots/screenshot_ec2.jpg" alt="Queues page" width="450" height="240" style="object-fit: fill; border-radius: 8px;"></a> |

## Quick Start
### Floci:
When running floci, add `-e FLOCI_SECURITY_EXTRA_CORS_ALLOWED_ORIGINS="http://localhost:8080,http://localhost:3000" ` to 
your docker run to allow requests from browser.
Then run the following commands
```bash
cd frontend
npm install
npm run build
cd ..
node scripts/serve-static.mjs
# -> http://localhost:8080
```
Once you open the website at http://localhost:8080, click settings button on top right and add the floci url.

### Emulators without CORS support (fakecloud, ElasticMQ, stock floci):
Some emulators don't send CORS headers, so the browser blocks their responses even though the emulator works fine
from the CLI. Run the bundled CORS bridge next to the app and point the workbench at the bridge instead.

Build and serve the app:
```bash
cd frontend
npm install
npm run build
cd ..
node scripts/serve-static.mjs
# -> http://localhost:8080
```

In a second terminal, start the bridge (forwards `http://localhost:4567` → the emulator on `http://localhost:4566`):
```bash
cd frontend
npm run cors-proxy
```

Once you open the website at http://localhost:8080, click settings button on top right and add `http://localhost:4567`
(the bridge), not the emulator port directly. If the emulator isn't on port 4566, start the bridge with
`TARGET=http://localhost:5000 PORT=4567 node scripts/cors-proxy.mjs`.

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
