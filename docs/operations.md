# FitnessFlare — Operations

How the app is deployed and what has to be set up by hand. Written for T0.3 of the [implementation plan](implementation-plan.md), and ported from Recipeflare's operations note.

**This document names settings and never gives their values.** The repository is public, and so are its CI logs. Hostnames, the account ID and the API token live only in GitHub secrets and in Cloudflare.

## What runs where

| | Staging | Production |
| --- | --- | --- |
| Worker | `fitnessflare-staging` | `fitnessflare` |
| Wrangler config | `env.staging` in `wrangler.jsonc` | Top level of `wrangler.jsonc` |
| D1 database (binding `DB`) | `fitnessflare-staging` | `fitnessflare` |
| R2 bucket (binding `BLOBS`) | `fitnessflare-staging-blobs` | `fitnessflare-blobs` |
| Jobs queue (binding `JOBS`) and its dead-letter queue | `fitnessflare-staging-jobs`, `fitnessflare-staging-jobs-dlq` | `fitnessflare-jobs`, `fitnessflare-jobs-dlq` |
| Daily sweep (Cron Trigger) | `0 10 * * *`, UTC | `0 10 * * *`, UTC |
| Hostname | The `APP_HOSTNAME` secret of the `staging` environment | The `APP_HOSTNAME` secret of the `production` environment |
| Deployed | Automatically, on every merge to `main`, after CI passes | By hand from the Actions tab, from `main` only |
| GitHub environment | `staging` | `production` |

Wrangler creates the database and the bucket on the first deploy and finds them by name afterwards. No resource ID is ever committed. The `workers.dev` and preview addresses are off for both, so each Worker is reached only on its own hostname.

There is no Cloudflare Access in front of either: the app has its own sign-in (decision 3 of the plan). A deployed Worker serves the app, whose sign-in screens and shell are connected from T0.12, `/api/v1/health`, the sign-in library's routes under `/api/v1/auth/`, `/api/v1/me`, the invitation lookup, `/api/v1/install` (whether anyone has signed up yet) and the admin routes (T0.7). Only the first person to sign up on an empty install can do so without an invitation; that person becomes the owner on their first request to `/api/v1/me` or any other signed-in route. Opening the app's address on an empty install shows that person the owner's sign-up. Everyone after needs an invitation.

Each Worker has a Rate Limiting binding, `AUTH_RATE_LIMIT`, that counts sign-in attempts per client address: 20 a minute. Its namespace is `7301` for production and `7302` for staging. A namespace is a number chosen in `wrangler.jsonc`, not an ID Cloudflare assigns, and it is not secret. It must not be used by another Worker in the account, or the two would share counts. Nothing needs setting up: the deploy makes the binding. The Workers Scripts permission of the deploy token is expected to cover it; the first staging deploy after T0.7 merges confirms it.

## One-time setup

Do these in order, before merging T0.3: from then on every merge to `main` deploys staging, and the deploy fails until the settings below exist.

### 1. Repository secrets

In GitHub: **Settings** > **Secrets and variables** > **Actions** > **Secrets** > **New repository secret**.

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | An API token with the two policies below |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account ID |

Make the token under **My Profile** > **API Tokens** > **Create Token**. Starting from the **Edit Cloudflare Workers** template is fine, but it has no D1 permission and several the deploys do not need, so the result must be exactly these two policies (the dashboard checked on 30 Nov 2026 builds a token from policies, each with its own scope):

| Policy scope (the dropdown at the top of the policy) | Permissions |
| --- | --- |
| **Entire Account** | **Workers Scripts** Edit, **D1** Edit, **Workers R2 Storage** Edit, **Queues** Edit, **Account Settings** Read |
| **Specified Domains**, with the domain the hostnames are in | **Workers Routes** Edit |

Remove anything else the template brings: Workers KV Storage, Workers Tail, User Details and User Memberships. The deploys pass `CLOUDFLARE_ACCOUNT_ID`, so Wrangler does not need to look the account up. The box under the scope dropdown searches permissions by name; it does not choose a domain. Some permissions are labelled Write instead of Edit; they are the same level. The **Continue to summary** page should list the six permissions above and nothing more.

The account policy cannot yet be narrowed to the Workers, the database and the bucket, because the first deploys create them. These are the permissions Recipeflare's first deploys needed to create a database and a bucket and attach a custom domain, with **Queues** Edit added for the jobs queues of Phase 2 (T2.3).

**Adding Queues to the token you already have (T2.3, the owner's step).** Under **My Profile** > **API Tokens**, open the deploy token's **...** menu > **Edit**, add **Queues** Edit to the **Entire Account** policy, and save. The token's value does not change, so the GitHub secret stays as it is. Until this is done, the first deploy after T2.3 merges fails at "create queue" with an authentication error, and changes nothing else. The Docs did not say on 10 Dec 2026 which permission `wrangler queues create` needs; the first staging deploy confirms Queues Edit is enough.

### 2. Choose two hostnames

Pick a staging hostname and a production hostname, in a domain that is on Cloudflare. The production hostname can be changed later: that is a change to the secret and a deploy, not a code change. The [Phase 2 plan](phase-2-plan.md#103-the-address) says what follows for each member when it does. (It was planned to move at the Phase 2 gate; the owner decided on 10 Dec 2026 that it stays.)

Neither hostname may already have a DNS record. Nothing needs creating: the deploy attaches the hostname to the Worker as a custom domain, and Cloudflare adds the DNS record and the certificate.

### 3. GitHub environments

In GitHub: **Settings** > **Environments** > **New environment**. Create `staging` and `production`, and in each add this **environment secret**:

| Secret | Value |
| --- | --- |
| `APP_HOSTNAME` | That environment's hostname, with no `https://` and no path |
| `AUTH_SECRET` | The sign-in library's signing secret: a random string of at least 32 characters, different for each environment. Make one with `openssl rand -hex 32` |

They are secrets, not variables, so that GitHub masks them in the public deploy logs. A deploy with a hostname and no `AUTH_SECRET` stops before it builds.

Changing `AUTH_SECRET` signs everyone out, and makes existing TOTP secrets and backup codes unreadable, because they are stored encrypted with it. Set it once and leave it.

**Alerts on a locked phone (T3.32).** Add two more environment secrets to each environment, a key pair of its own for each, so that the server can send a rest's or a timer's alert to a locked iPhone by Web Push:

| Secret | Value |
| --- | --- |
| `VAPID_PUBLIC_KEY` | The public key: an uncompressed P-256 point, 65 bytes, in base64url (87 characters) |
| `VAPID_PRIVATE_KEY` | Its private key: 32 bytes, in base64url (43 characters) |

Make a pair on your own computer, never in CI, with Node: `node -e 'const k=require("crypto").generateKeyPairSync("ec",{namedCurve:"P-256"}).privateKey.export({format:"jwk"});const b=s=>Buffer.from(s,"base64url");console.log("VAPID_PUBLIC_KEY",Buffer.concat([Buffer.from([4]),b(k.x),b(k.y)]).toString("base64url"));console.log("VAPID_PRIVATE_KEY",k.d)'`. Paste each into its secret, then clear the terminal. The next deploy passes them to the Worker. Without them the app offers no alerts and says so; nothing else changes. Changing the pair later stops every phone's alerts until each member turns **Alerts on a locked phone** off and on again.

On the `production` environment also set:

- **Required reviewers:** leave it off. Starting the deploy by hand is the approval (the owner's decision of 30 Nov 2026, in the plan's Decisions). Anyone who can run workflows in the repository can then deploy production, so turn it on, with yourself as reviewer and **Prevent self-review** off, if someone else is ever given write access.
- **Deployment branches and tags:** **Selected branches and tags**, with `main` only.

### 4. First deploys

Merging T0.3 to `main` deploys staging. Then run the production deploy once (see below). Each first deploy creates that environment's database and bucket and attaches its hostname.

## Deploying

**Staging** deploys by itself when a pull request merges to `main` and the checks pass (the `deploy-staging` job in `.github/workflows/ci.yml`). To try a branch on staging before it merges: **Actions** > **Deploy** > **Run workflow**, choose the branch, and leave the target as `staging`.

**Production**: **Actions** > **Deploy** > **Run workflow**, on `main`, with the target `production`. The run runs lint, typecheck, the two database checks and the tests, then deploys; it does not wait for a further approval. It refuses to deploy production from any branch but `main`.

Both run the same script, `scripts/deploy.mjs`, which:

1. fails at once if `APP_HOSTNAME` is missing or is not a plain hostname, without printing it;
2. builds the web app;
3. applies any database migrations to that environment's remote database, with `wrangler d1 migrations apply DB --remote`;
4. makes each queue the Wrangler file names for that environment if it does not exist yet (`wrangler queues info`, then `wrangler queues create`), since Wrangler will not deploy a consumer of a missing queue (T2.3);
5. sets the Worker secrets: `AUTH_SECRET` from the environment, and `APP_ORIGIN`, which it makes from `APP_HOSTNAME` as `https://<hostname>`;
6. deploys the Worker with the hostname as its custom domain, its queue consumers and its Cron Trigger.

Everything Wrangler prints passes through the script, which replaces anything shaped like a Cloudflare ID, the hostname, and every domain above the hostname. GitHub masks the secrets themselves.

Migrations run before the new code is uploaded, so each migration must work with the code that is already live. Migrations only move forward. D1 records each one it has applied, by its folder's path, in the database's own `d1_migrations` table; a migration already recorded is skipped.

## Checking a deploy

- Open `https://<hostname>/api/v1/health`. It should answer `{"status":"ok"}`.
- Open the hostname. The app's page should load.
- Open `https://<hostname>/api/v1/auth/ok`. It should answer `{"ok":true}`. A 503 with `auth_not_configured` means the Worker has no `AUTH_SECRET` or `APP_ORIGIN`.
- In the deploy log, the step "apply database migrations" should list each new migration with a tick, or say there is nothing to apply. To see what a database has applied, with Wrangler signed in: `pnpm exec wrangler d1 migrations list DB --remote --env staging` lists the ones still waiting (`--env ""` for production).
- In the Cloudflare dashboard, under **Workers & Pages**, the Worker's **Settings** > **Domains & Routes** should list the hostname as a custom domain, with **workers.dev** and **Preview URLs** off.
- In the deploy log, the hostname should appear only as `***` or `<hostname>`, and IDs only as `<id>`. A `workers.dev` address there means something is wrong: the script is set to fail before that can happen.

## Rolling back

In the Cloudflare dashboard, open the Worker, go to **Deployments**, and roll back to the previous version. This restores the code and static files at once.

A rollback does not undo a database migration. Migrations are written so that the previous release still works after them, which is what makes rolling back the code safe. To undo a bad migration, restore the database with D1 Time Travel to the minute before the deploy began, with Wrangler signed in:

```bash
pnpm exec wrangler d1 time-travel restore DB --env staging --timestamp <time before the deploy>
```

Use `--env ""` for production. Everything written after that time is lost, so do it promptly. Time Travel keeps 30 days on the Workers Paid plan.

## Deploying from a computer

Not needed for normal work. With Wrangler signed in (`pnpm exec wrangler login`) and the hostname in the shell environment:

```bash
APP_HOSTNAME=<hostname> REQUIRE_HOSTNAME=true pnpm run deploy:staging
```

`pnpm run deploy --dry-run` builds and bundles without contacting Cloudflare. Use `pnpm run deploy`, not `pnpm deploy`, which is a different pnpm command.

## Settings, by name

Every setting the deploys read. Later tasks add theirs here.

| Name | Kind | Where | Read by |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Secret | Repository | Wrangler |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Repository | Wrangler |
| `APP_HOSTNAME` | Secret | `staging` and `production` environments | `scripts/deploy.mjs` |
| `REQUIRE_HOSTNAME` | Set to `true` in the workflows | — | `scripts/deploy.mjs` |
| `AUTH_SECRET` | Secret | `staging` and `production` environments; Worker secret | `scripts/deploy.mjs`, then the Worker's sign-in |
| `APP_ORIGIN` | Worker secret, made by the deploy from `APP_HOSTNAME` | — | The Worker's sign-in, and the sender named in each alert's signature (T3.32) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Secret | `staging` and `production` environments; Worker secrets | `scripts/deploy.mjs`, then `apps/worker/src/push.ts`: alerts on a locked phone (T3.32). Optional: without them, no alerts |
| `AUTH_MODE`, `DEV_MEMBER_EMAIL`, `DEV_CREDENTIAL` | Local only, in `.dev.vars`; never set on a deployed Worker | — | The dev provider, on `localhost` only |
| `AUTH_RATE_LIMIT` | Rate Limiting binding, in `wrangler.jsonc` | — | The Worker, in front of `/api/v1/auth` |
| `JOBS` | Queue binding, in `wrangler.jsonc`; made by the deploy | — | `apps/worker/src/jobs/` only |
| `IMAGES` | Images binding, in `wrangler.jsonc`; names no resource | — | `apps/worker/src/photos.ts`: a progress photo's two copies (T2.7). Without it, or when the account cannot transform images, a photo is shown as it was sent |

## Local sign-in

`pnpm dev` needs the two sign-in settings in a `.dev.vars` file at the repository root, which git ignores. Copy `.dev.vars.example` to `.dev.vars` and put any local string of 32 characters or more in `AUTH_SECRET`. `APP_ORIGIN` is the address the browser uses: `http://localhost:5173` with `pnpm dev`, `http://localhost:8787` with `pnpm dev:worker` alone. Without them the sign-in routes answer 503 and Wrangler warns that the secrets are missing.

To skip signing in while working on the app, add `AUTH_MODE=dev` and `DEV_MEMBER_EMAIL` to `.dev.vars` (both are in the example, commented out). Every request to `localhost` is then signed in as that address: the owner on an empty local database, otherwise the member with that address. It works on `localhost` only; on any other hostname the setting does nothing. A browser that has a session cookie is signed in by the session instead.

Wrangler does not read these from `.dev.vars` itself: because `wrangler.jsonc` declares `secrets.required`, it loads only `APP_ORIGIN` and `AUTH_SECRET` from the file and drops every other line (`--env-file` is filtered the same way). `pnpm dev` and `pnpm dev:worker` start Wrangler through `scripts/dev-worker.mjs`, which reads `AUTH_MODE`, `DEV_MEMBER_EMAIL` and `DEV_CREDENTIAL` from `.dev.vars` and passes them as `--var` flags; Wrangler lists them as "(hidden)". They are kept out of `secrets.required`, which every deploy checks, and out of `vars`, which every deploy would carry. A bare `wrangler dev` starts without them, and every request is then unauthenticated. A new local-only setting is added to `LOCAL_ONLY` in that script.

## Food providers (T1.9)

Searching online asks Open Food Facts and USDA FoodData Central; looking up a barcode asks Open Food Facts. Each answer is kept in the Workers cache for a day, by provider and query.

- **USDA needs a key**, free, from https://fdc.nal.usda.gov/api-key-signup. It allows 1,000 requests an hour. The owner or an admin saves it in the app, under **More** > **Food providers**. The app keeps it sealed with a key derived from `AUTH_SECRET` and never shows it again; changing `AUTH_SECRET` makes it unreadable, and the screen then asks for it again. Until a key is saved, USDA answers "unavailable", which the screens show beside Open Food Facts' results.
- **Open Food Facts asks for a contact address** in the User-Agent, saved on the same screen. Without one the app sends its name alone.
- Neither is a deploy setting: each install, staging and production included, keeps its own in its own database. For local work, save them on the same screen of the local app.

**What stays a deploy setting, and why.** Every other setting in the table above has to: `APP_HOSTNAME` puts the Worker on its address before the app can run; `APP_ORIGIN` is what passkeys and the same-origin check trust, so the app must not be able to change it; `AUTH_SECRET` signs sessions and seals the USDA key, so it cannot sit in the database it protects; and the Cloudflare token and account ID are GitHub's to deploy with, never the app's.

## Jobs and the daily sweep (T2.3)

Jobs are work that runs outside a request: from T2.14, imports and exports. Each is a row in `jobs`, its member's own, and runs a stage per message on the jobs queue, which this same Worker consumes. A message that fails is tried again three times; then it moves to the dead-letter queue, whose consumer (the same Worker) marks the job failed with `retries_exhausted`. A member sees their own jobs at `/api/v1/profiles/me/jobs` and can cancel one.

The daily sweep runs at 10:00 UTC. It deletes idempotency keys older than a day; for each active member, through their own scope, it removes pending uploads older than a day, a job's files older than seven days, objects in the bucket with no row, marks jobs that have not moved for an hour as failed (`stuck`), cancels jobs left waiting for review for seven days (an import, or an activity file), removes progress photos sent and never placed after a day, and removes activity files, tracks and display copies older than a day that no activity holds and no file still being read, waiting for review or failed in the last seven days holds (T3.28); then it removes objects under the ID of a member who no longer exists, and the exercise catalog's pictures (`catalog_exercise_images/`) that no row names (T3.28). It logs only counts.

**Checking them.** In the dashboard, **Storage & Databases** > **Queues** should list both queues of the environment, with the Worker as the consumer of each. The Worker's **Settings** > **Trigger Events** should show the cron. The Worker's logs show `sweep: done` once a day. To run the sweep on a local Worker, after `pnpm db:migrate:local`: start `pnpm dev:worker`, then open `http://localhost:8787/cdn-cgi/local/scheduled` (Wrangler never runs a cron by itself locally).

**A job that failed** shows its code on the job (`GET /api/v1/profiles/me/jobs/<id>`). `retries_exhausted` means a stage kept failing: the Worker's logs at that time say why. `stuck` means a stage stopped for an hour. `not_queued` means a stage's next message could not be sent. In each case the member starts the job again.

## Map tiles file (T3.24)

An activity's track is drawn over a map only when the bucket holds the install's own tiles file. Nothing in the app writes it: the owner puts it there by hand, and every member reads it through their own profile (`GET /api/v1/profiles/me/map/tiles`). With no file, a track is drawn alone.

1. Make a PMTiles file of the household's region from a Protomaps daily build, with the `pmtiles` command-line tool: `pmtiles extract <a build's address> region.pmtiles --bbox=<west>,<south>,<east>,<north> --maxzoom=15`. A county is tens of megabytes; a state a few hundred. Do not commit the file or its area.
2. Put it in each install's bucket at the key `map/tiles.pmtiles`: `pnpm exec wrangler r2 object put fitnessflare-blobs/map/tiles.pmtiles --file region.pmtiles --remote` for production (`fitnessflare-staging-blobs` for staging, as `wrangler.jsonc` names them). Wrangler takes a file up to 300 MB; a larger one goes up with an S3 tool against R2's S3 address.
3. Under **More** > **Map**, check the area and the size, and the credit (by Default "© OpenStreetMap contributors"; OpenStreetMap's license asks for it). The same screen turns the map off for everyone.

A replaced file is read afresh: its tag is in the address the app asks for. Removing the object removes the map.

## Members, invitations and reset links

There is no email (the plan's Decisions). The owner and admins hand links over themselves, by any means.

- **Invite someone:** in the app, More, then Members and invitations, then Invite someone (T0.17), as the owner or an admin. It makes a link to send, with the iPhone's share sheet or by copying; opening it on a phone shows the invitation screen, which makes the account and then asks for a passkey. It lasts 7 days and works once, for that address only. Only the owner can invite an admin. Underneath it is `POST /api/v1/admin/invitations` with `{ id, email, role }`; asking again with the same `id` gives the same link.
- **A forgotten password:** in the household, open the member and choose Make a reset link (`POST /api/v1/admin/members/<id>/reset-link`). The link opens a screen that sets a new password once, within a day, signs the member out everywhere and removes their passkeys, so they add a new one after signing in. The owner can make one for anyone; an admin for members only. Nobody can make one for the owner. Whoever holds the link can sign in as the member, so every link is recorded with who made it, and the member is shown it for 30 days; nothing removes the record.
- **Someone leaves:** in the household, open the member and choose Turn off sign-in (`PATCH /api/v1/admin/members/<id>` with `{ version, status: "disabled" }`). It ends their sessions and stops them signing in. Their data stays, and Turn sign-in back on undoes it.

### If the owner is locked out

Nobody outranks the owner, so nobody can make them a reset link. The owner's way back is a passkey, the password, or a TOTP backup code. If those are lost, the owner can recover with Wrangler signed in on a computer (`pnpm exec wrangler login`), against the database of the environment concerned (`--env staging`, or `--env ""` for production). These write to the sign-in library's own tables, and are written for better-auth 1.7.29: check them against the library's version before use.

- **The password is known, TOTP is lost:** turn TOTP off, then sign in with the password and set it up again.

  ```bash
  pnpm exec wrangler d1 execute DB --remote --env staging --command "DELETE FROM two_factor WHERE user_id = (SELECT id FROM user WHERE email = '<owner address>'); UPDATE user SET two_factor_enabled = 0 WHERE email = '<owner address>';"
  ```

- **The password is lost too:** make a reset token by hand, valid for an hour, then open `https://<hostname>/reset-password#<token>` (the screen that sets a new password). Make the token with `openssl rand -hex 24`. Setting the password removes the owner's passkeys and ends their sessions; add a new passkey after signing in. A token made this way is not recorded in `password_resets`: the owner made it.

  ```bash
  pnpm exec wrangler d1 execute DB --remote --env staging --command "INSERT INTO verification (id, identifier, value, expires_at, created_at, updated_at) SELECT lower(hex(randomblob(16))), 'reset-password:<token>', id, (unixepoch() + 3600) * 1000, unixepoch() * 1000, unixepoch() * 1000 FROM user WHERE email = '<owner address>';"
  ```

Neither command is printed by anything in the repository, and the owner's address is typed only on the owner's own computer.

## Reading a sign-in's CPU time

Workers Logs are on for both Workers (`observability` in `wrangler.jsonc`). In the Cloudflare dashboard: **Workers & Pages** > the Worker > **Observability**, filter on the request path, for example `/api/v1/auth/sign-in/email`, and read the CPU time of each invocation.
