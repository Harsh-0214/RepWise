# Deploying Repwise

All three services have free tiers. Do them in this order, because each step needs a URL from the one before.

## 1. Database: Neon

1. Sign in at https://neon.tech and create a project named `repwise` (pick the region closest to you).
2. Copy the connection string from the dashboard. It looks like
   `postgresql://user:password@ep-xxx.region.aws.neon.tech/neondb?sslmode=require`.
3. Change the start from `postgresql://` to `postgresql+psycopg://` so SQLAlchemy uses the psycopg driver. Keep this string private.
4. In the project settings, check that point-in-time restore is on.

## 2. API: Render

1. Sign in at https://render.com with GitHub and choose **New > Web Service**, then pick the `RepWise` repo.
2. Settings:
   - **Root Directory:** `api`
   - **Language / Runtime:** Docker (it uses `api/Dockerfile`)
   - **Instance type:** Free
   - **Health Check Path:** `/health`
3. Environment variables:
   - `DATABASE_URL` = the Neon string from step 1
   - `CORS_ORIGINS` = `http://localhost:3000` for now
4. Deploy. When it is live, open `https://<your-service>.onrender.com/health` and check you see `{"status":"ok"}`.

Note: free Render services sleep after about 15 minutes idle, so the first request after a pause takes up to a minute.

## 3. Web: Vercel

1. Sign in at https://vercel.com with GitHub and choose **Add New > Project**, then import `RepWise`.
2. Set **Root Directory** to `web`. Vercel detects Next.js by itself.
3. Add the environment variable `NEXT_PUBLIC_API_URL` = your Render URL (no trailing slash).
4. Deploy and open the Vercel URL.

## 4. Connect them

1. Back in Render, set `CORS_ORIGINS` to `http://localhost:3000,https://<your-app>.vercel.app` and save (it redeploys).
2. Reload the Vercel site. It should say **API is up**.

From now on, every push to `main` redeploys both services automatically.
