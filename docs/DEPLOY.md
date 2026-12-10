# Deploying Repwise (free, no credit card)

Three free services, none of which ask for a card:

| Piece | Where | Free plan |
|---|---|---|
| Web app (Next.js) | **Vercel**, Hobby plan | Free for personal projects |
| API (FastAPI, Docker) | **Render**, free web service | 750 hours/month, 512 MB RAM |
| Database (Postgres) | **Neon**, free plan | 1 GB storage, 100 compute-hours/month |

## Staying at $0

- **Don't add a payment method** to Render or Neon. Without one, they pause a free service when it hits a limit instead of charging you.
- Leave every plan on **Free** or **Hobby**, and don't add paid add-ons.
- **Cold starts:** a free Render service goes to sleep after 15 minutes with no traffic. The next request wakes it, which takes about a minute, and the page shows "Checking API…" until it's up. Neon also sleeps after 5 minutes idle, but wakes in under a second.

Do the steps in this order, because each one needs a URL or string from the one before.

## 1. Database: Neon

1. Sign up at https://neon.com (GitHub login works) and create a project named `repwise`. Pick a US East region, close to Render's default region.
2. On the project dashboard, click **Connect** and copy the connection string. It looks like
   `postgresql://user:password@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require`.
   It contains the password, so keep it private and never commit it.

## 2. API: Render

1. Sign up at https://render.com with GitHub, choose **New > Web Service**, and pick the `RepWise` repo.
2. Settings:
   - **Name:** `repwise-api`
   - **Root Directory:** `api`
   - **Language / Runtime:** Docker (it uses `api/Dockerfile`)
   - **Region:** Ohio (US East), close to Neon
   - **Instance Type:** Free
   - **Health Check Path:** `/health`
3. **Environment Variables:**
   - `DATABASE_URL` = the Neon string from step 1
   - `CORS_ORIGINS` = `http://localhost:3000` for now
4. Click **Deploy**. On start, the container runs the database migrations, then the API. When the log says it's live, open `https://repwise-api.onrender.com/health` (your URL is shown at the top) and check you see `{"status":"ok"}`.

## 3. Web: Vercel

Your Vercel project `repwise` is already linked to this repo. In Vercel, open **repwise > Settings**:

1. **Build and Deployment > Root Directory** must be `web`.
2. **Environment Variables:** add `NEXT_PUBLIC_API_URL` = your Render URL (no trailing slash), for Production and Preview.
3. **Deployments:** redeploy the latest `main` deployment so it picks up the variable.
4. **Deployment Protection:** if visitors are asked to log in to Vercel, set Vercel Authentication to apply to preview deployments only, so your production URL is public.

## 4. Connect them

Back in Render, set `CORS_ORIGINS` to `http://localhost:3000,https://<your-app>.vercel.app` and save. Render redeploys by itself.

Open your Vercel URL. After up to a minute (Render waking up), it should say **API is up**.

## Redeploying

Nothing to do: every push to `main` redeploys both the web app (Vercel) and the API (Render).

## Moving to Google Cloud later

The API's Docker image runs unchanged on Google Cloud Run. [DEPLOY_GCP.md](DEPLOY_GCP.md) has the full $0 GCP setup, and [GCP_NOTES.md](GCP_NOTES.md) explains each GCP piece and common interview questions.
