# BUNDLEBAY V2 - UNIVERSAL DEPLOYMENT & INTEGRATION MANUAL

## 1. System Overview
BundleBay is a Ghanaian mobile data marketplace for MTN, Telecel, and AT data packages, built with React 19, Vite, TypeScript, Express, Paystack, DataMartGH, and Firebase (`bundlebay`).

- **Market**: Ghana (GHS / GH₵)
- **Primary Support WhatsApp**: `+233598812715`
- **Private Control Centre**: `/control-centre`
- **Health Check Endpoint**: `/api/health`

---

## 2. Environment Variables (`.env`)

Live API secrets (`PAYSTACK_SECRET_KEY`, `DATAMART_API_KEY`, `ADMIN_ACCESS_KEY`, `GEMINI_API_KEY`) are never hardcoded in git-tracked files. Provide them via your platform's **Environment Variables** panel (or paste a single base64-encoded `.env` string into `BUNDLEBAY_ENV_B64`).

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `PAYSTACK_PUBLIC_KEY` | Yes | Live/test Paystack public key (`pk_...`) |
| `PAYSTACK_SECRET_KEY` | Yes | Paystack secret key (`sk_...`) for verification & webhooks |
| `DATAMART_API_KEY` | Yes | DataMartGH developer API key |
| `ADMIN_ACCESS_KEY` | Yes | Control Centre master access key |
| `ORDER_CANCEL_CODE` | Yes | Admin order cancellation security code |
| `SESSION_SECRET` | Recommended | 32+ char random string signing admin sessions |
| `GEMINI_API_KEY` | Optional | Enables AI Customer Support Assistant |
| `APP_URL` | Recommended | Canonical live origin (e.g. `https://your-app.com`) |
| `FIREBASE_PROJECT_ID` | Optional | Defaults to `bundlebay` |
| `SUPER_ADMIN_EMAIL` | Optional | Defaults to `coverup812@gmail.com` |
| `DATA_DIR` | Optional | Persistent volume mount path for JSON backups (defaults to app root or `/tmp/bundlebay-data` on serverless) |
| `BUNDLEBAY_ENV_B64` | Optional | Single-variable base64 `.env` payload (`base64 -w0 .env`) decoded automatically at startup |

---

## 3. Deploy on ANY Platform

### A. Vercel (`vercel.json` + `api/index.ts`)
1. Import repository on **vercel.com** (Framework Preset: **Vite**).
2. `vercel.json` configures `npm run vercel-build` and routes `/api/*` through `api/index.ts`.
3. Add your environment variables in **Project Settings → Environment Variables** and redeploy.
4. Add your `*.vercel.app` domain to **Firebase Console → Authentication → Settings → Authorized domains**.

### B. Netlify (`netlify.toml` + `netlify/functions/api.ts`)
1. Import repository on **netlify.com**:
   - **Build command:** `npm run netlify-build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
2. Add your environment variables in **Site configuration → Environment variables** and redeploy.
3. Add your `*.netlify.app` hostname to **Firebase Console → Authorized domains**.

### C. Render (`render.yaml`)
1. Connect repo as a **Blueprint** or **Web Service** on **render.com**.
2. Build Command: `npm install --include=dev && npm run build`
   Start Command: `npm run start`
   Health Check Path: `/api/health`
3. Paste environment variables in **Environment** (or upload `.env` as `/etc/secrets/.env`).

### D. Railway (`railway.json`)
1. Connect repository on **railway.app** (NIXPACKS / Railpack reads `railway.json` automatically).
2. Add your environment variables in **Variables** and deploy.
3. Optionally mount a Railway Volume (e.g. `/app/data`) and set `DATA_DIR=/app/data`.

### E. Fly.io (`fly.toml` + `Dockerfile`)
1. Run `fly launch --no-deploy` (uses the included `fly.toml` and `Dockerfile`).
2. Set secrets: `fly secrets set PAYSTACK_PUBLIC_KEY=... PAYSTACK_SECRET_KEY=... DATAMART_API_KEY=... ADMIN_ACCESS_KEY=... ORDER_CANCEL_CODE=... SESSION_SECRET=... GEMINI_API_KEY=...`
3. Run `fly deploy`.

### F. Heroku / Dokku / DigitalOcean App Platform (`Procfile`)
1. Connect repo; Node buildpack runs `npm run build` and `Procfile` starts `web: npm run start`.
2. Add environment variables and ensure `NODE_VERSION` / Node `>=22.12.0` is active.

### G. Google Cloud Run / Docker / Coolify / Koyeb / Any VPS (`Dockerfile`)
```bash
docker build -t bundlebay .
docker run -d -p 3000:3000 \
  --env-file .env \
  -v bundlebay_data:/app/data \
  -e DATA_DIR=/app/data \
  bundlebay
```
- Or run directly with Node 22+ on any VPS:
```bash
npm install --include=dev && npm run build && NODE_ENV=production npm start
```
- Express automatically binds `0.0.0.0:${PORT || 3000}` and serves both `/api/*` and the production SPA (`dist/`).

---

## 4. Paystack & DataMartGH Webhooks
- **Paystack Webhook URL**: `https://<your-domain>/api/paystack/webhook`
- **DataMartGH Webhook URL**: `https://<your-domain>/api/datamart/webhook`

---

## 5. Verification Commands
```bash
npm run lint
npm run build
npm run test:transactions
```
