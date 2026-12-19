# Deploying Async: S3 for the frontend, a free Node host for the API

```
Visitor ── https://asyncubg.s3.amazonaws.com/index.html ──▶ S3 bucket "asyncubg" (static React app)
   │
   └─ app-config.js says: apiBase = https://<backend-host>
        /api/*  /stream/*  /firefox-vm/*  ──▶ Node backend (server.js) on Render / Railway / Fly / any VM
```

- **S3 bucket `asyncubg` (region us-east-1)** holds the static frontend: the React app (`/index.html` + `/app-dist/**`), `app-config.js`, and the legacy static folders. Public read-only.
- **The Node backend** (`server.js`) runs on a free host and serves everything dynamic: `/api/*` (TMDB, AI, chat, VMs), `/stream/*` (Tako relay), and `/firefox-vm/*` — our own Firefox-in-WASM VM, which needs response headers and a WebSocket that S3 cannot provide.
- **`app-config.js`** tells the S3-hosted app where the backend is. The backend allows cross-origin calls (`cors()`), so no proxy is needed.

Files in this folder:

| File | Purpose |
|---|---|
| `deploy-s3.sh` | Creates/configures the bucket and syncs the built frontend + `app-config.js` to it |
| `s3-public-read-policy.json` | Bucket policy template (public `s3:GetObject`) |
| `../.github/workflows/deploy-s3.yml` | GitHub Action: every push to `main` rebuilds and deploys to S3 |
| `../render.yaml` | Render Blueprint for the Node backend |
| `aws-cloudfront.yaml`, `upload-frontend.sh` | Optional upgrade: put CloudFront (HTTPS custom domain, caching) in front of the bucket |
| `install-server.sh`, `.env.example` | Only if you prefer your own Ubuntu server (EC2/Lightsail) instead of Render |

---

## 1. Backend on Render (free)

1. Push this project to GitHub (repo `ktxojdev/asyncubg` or any repo you own).
2. On [render.com](https://render.com): **New → Blueprint** → pick the repo. Render reads `render.yaml` and creates the `async-backend` web service (`plan: free`).
   - If you prefer a manual **New → Web Service**: runtime Node, build `npm ci --omit=dev`, start `npm start`, health check `/api/providers`, plan Free.
3. In the service's **Environment** tab set `TMDB_API_KEY` and `ADMIN_PANEL_SECRET` (and `TAKO_KEY`, `HYPERBEAM_API_KEY`, `OPENROUTER_API_KEY` if you have them). These stay in Render, never in the repo.
4. When it goes live, copy its URL — e.g. `https://async-backend.onrender.com`. Check `https://<backend>/firefox-vm/index.html` returns the Firefox VM page and `https://<backend>/api/providers` returns JSON.

Notes about Render's free plan: it sleeps after ~15 minutes without traffic, so the next visit takes 30–60 s to wake; the disk is ephemeral, so `data/chat-local.json` and uploads reset when it redeploys or restarts. For chat/profiles/uploads that survive, set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (the chat code already uses Supabase when configured).

## 2. S3 bucket `asyncubg`

The bucket name is global; to use the exact URL `https://asyncubg.s3.amazonaws.com/...` the bucket must live in **us-east-1**.

Easiest way — from your AWS **CloudShell** (or any machine with the AWS CLI), from the unzipped project folder:

```bash
S3_BUCKET=asyncubg API_BASE=https://async-backend.onrender.com bash deploy/deploy-s3.sh
```

The script creates the bucket if needed, turns on public read-only access via a bucket policy, builds the client, uploads it, and writes `app-config.js`. First time without Node available (CloudShell): run the build part on your computer or let GitHub Actions do it (step 3).

## 3. Connect GitHub to the S3 bucket (one-time, ~10 minutes)

Do this **after** the backend from section 1 is live, because GitHub needs its URL.
Nothing here is sent to anyone: the AWS key goes straight into GitHub's encrypted Secrets,
the backend keys go straight into Render's Environment tab.

### 3a. Create a deploy key for GitHub (IAM user in AWS)

1. AWS console → **IAM** → **Users** → **Create user**. Name: `async-github-deploy`. Do **not** tick console access → Next.
2. **Attach policies directly → Create policy → JSON** tab → replace everything with the contents of [`deploy/github-actions-s3-policy.json`](github-actions-s3-policy.json) (it only allows the `asyncubg` bucket: list, create, set public-read, put/delete objects). Name it `async-s3-deploy` → Create.
3. Back in the user: tick `async-s3-deploy` → Next → **Create user**.
4. Open the user → **Security credentials** → **Create access key** → use case "Other" → Create. Copy the **Access key ID** and the **Secret access key** (the secret is shown once). Keep them on your clipboard for the next step — do not paste them into chat or a file in the repo.

### 3b. Add them to the GitHub repo

Open the repo on GitHub → **Settings → Secrets and variables → Actions**.

- **Secrets** tab → **New repository secret**, twice:
  - `AWS_ACCESS_KEY_ID` = the access key ID
  - `AWS_SECRET_ACCESS_KEY` = the secret access key
- **Variables** tab → **New repository variable**:
  - `ASYNC_API_BASE` = your backend URL from section 1 (e.g. `https://async-backend.onrender.com`)
  - optional: `S3_BUCKET` = `asyncubg` (default), `AWS_REGION` = `us-east-1` (default)

### 3c. Put the project code in the repo

The workflow file `.github/workflows/deploy-s3.yml` has to be in the repo. Push the project to the repo's default branch (`main` or `master`):

- GitHub website: repo → **Add file → Upload files**, drag the unzipped project contents (excluding `node_modules/` and `.env`), commit to `main`. For a repo this size GitHub Desktop or `git push` from your computer is more reliable than the website uploader.
- The workflow ignores `node_modules/` on its own (it installs dependencies fresh), and `.env` is gitignored — your TMDB key must **not** be committed; it lives in Render.

### 3d. Run it

Push (or open the repo's **Actions** tab → *Deploy frontend to S3* → **Run workflow**). The job takes ~1 minute; then open `https://asyncubg.s3.amazonaws.com/index.html`.

**If the Action fails:**

| Message | Fix |
|---|---|
| `could not change the bucket's Block Public Access settings` or `could not set the public-read bucket policy` | The IAM user is missing the policy (re-check 3a step 2), or the AWS account blocks public access account-wide: S3 console → **Block Public Access settings for this account** → Edit → untick all four → Save. |
| `An error occurred (BucketAlreadyExists)` | The name `asyncubg` is taken in another region. Use a different `S3_BUCKET` variable (the URL becomes `https://<bucket>.s3.amazonaws.com/index.html`) or delete the old bucket. |
| `Credentials could not be loaded` | The two secrets are missing/misspelled in 3b. |
| The site loads but API calls fail (movies, chat, AI empty) | `ASYNC_API_BASE` variable is empty or the backend is asleep — open the backend URL once to wake it, then re-run the workflow. |

After this one-time setup every push to `main` deploys automatically, and you can re-run the workflow from the Actions tab at any time.

## 4. The link

- App: **`https://asyncubg.s3.amazonaws.com/index.html`** (or `https://asyncubg.s3.amazonaws.com/app-dist/index.html`)
- `app-config.js`: `https://asyncubg.s3.amazonaws.com/app-config.js`

A plain `https://asyncubg.s3.amazonaws.com/` (no file name) cannot show the app: the HTTPS S3 endpoint has no "index document" behaviour. Only the `s3-website-<region>` endpoint does, and that one is HTTP-only. If you want the bare address to open the app over HTTPS, put CloudFront in front of the bucket (the optional `aws-cloudfront.yaml` does this and can also attach your own domain).

Legacy non-React pages (`k.html` and the files under `js/`, `css/`, `static/`, `games/`) are uploaded too, but their hard-coded relative `/api/...` calls would hit S3, so treat the React app at `/index.html` as the site on S3.

## 5. The Firefox-in-WASM VM

- `public/firefox-vm/` is our own hosted copy of the Firefox-in-WebAssembly build (`HeyPuter/firefox-wasm` v0.0.1 "chrome-demo", MPL-2.0, see `public/firefox-vm/NOTICE.txt` and `LICENSE`). Gecko runs in the visitor's browser inside a WASM sandbox — no cloud VM, no Puter or webvm.io embed.
- The VMs page embeds `/firefox-vm/index.html` from the **backend** (not S3): the page needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers, which S3 cannot send, and its networking goes through a Wisp WebSocket at `/firefox-vm/wisp/` served by `server.js` (`@mercuryworkshop/wisp-js`).
- The two engine binaries (`gecko.wasm.zst` 34 MB, `chrome-assets.tar.zst` 18 MB) are not stored in the git repo/workspace. `scripts/ensure-firefox-vm.mjs` (run automatically by `npm start` via `prestart`, or `npm run vm:fetch`) downloads the pinned release once into `~/.cache/freecode-deps/firefox-vm/dist/`; `server.js` serves them from there. The first VM boot downloads ~50 MB; later loads are cached by the browser.
- On the backend host the engine files are fetched on each fresh instance start (Render redeploys/sleeps), which takes a few seconds.

## 6. Optional: CloudFront in front of S3

If you later want `https://app.yourdomain.com/` (bare address, HTTPS, caching worldwide), deploy `deploy/aws-cloudfront.yaml` with CloudFormation and point the backend origin at your Render URL. See the comments in that file and `upload-frontend.sh`. The S3-direct setup above does not need it.

## Limits and honest notes

- **Free tiers:** Render Free sleeps and has ephemeral disk; S3 storage is pennies, and S3 → internet transfer is free for the first 100 GB/month (then ~$0.09/GB). AWS's own free plan for new accounts is 6 months of credits; a Lightsail/EC2 instance (see `install-server.sh`) is the alternative if you prefer AWS for the backend, ~$5–8/month after credits.
- **No credentials in this workspace:** Freecode's workspace here has no GitHub or AWS login, and keys must never be pasted into chat. That is why deploys run through the GitHub Action or the `deploy-s3.sh` script on your side — after the one-time setup, pushing to GitHub (or running the Action) is the whole deploy.
- **Chat scale:** one backend instance = one shared chat store (`data/chat-local.json` + `data/uploads/` locally, or Supabase when `SUPABASE_*` is set). For real multi-instance scale, set Supabase and run more than one backend behind a load balancer.
