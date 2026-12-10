# Deploying Repwise

The web app runs on Vercel. The API and database run on Google Cloud. Everything costs **$0**, but **Google needs a credit card on file**. A no-card alternative using Render and Neon is in [DEPLOY_RENDER.md](DEPLOY_RENDER.md).

Goal: **$0 a month.** The web app goes on Vercel's free Hobby plan. The API and database go on Google Cloud's Always Free tier in **us-central1**.

| Piece | Where | Free tier |
|---|---|---|
| Web (Next.js) | Vercel, Hobby plan | Free for personal projects |
| API (FastAPI) | Cloud Run service `repwise-api` | 2M requests/month |
| Database (Postgres 17) | Docker on an e2-micro VM `repwise-db` | 1 e2-micro + 30 GB standard disk in us-west1, us-central1 or us-east1 |
| API Docker image | Artifact Registry | 0.5 GB storage |
| Building the image | Cloud Build, default pool | 2,500 build-minutes/month on e2-standard-2 (one build is about 2 minutes) |
| Database URL (and the optional coach key) | Secret Manager | 6 secret versions |

## Staying at $0 on Google Cloud

- **Google needs a credit card on file**, even for the free tier. You won't be charged as long as you stay inside the limits above, and this guide does.
- **If your free trial is over, Google can bill your card.** The budget alert and the Cloud Run spend cap below are your safety net.
- **A budget alert is step 1.** It emails you as soon as anything starts costing money, even a few cents, so you can stop it right away. It's only a warning, though: Google doesn't stop services automatically when you hit it.
- **These settings keep you inside the free tier. Don't change them:**
  - Region **us-central1** for everything.
  - The VM is an **e2-micro** with a **Standard persistent disk** of 30 GB or less. The console's default "Balanced" disk costs about $3 a month.
  - The VM has **no external IP**, which would cost about $3.65 a month. You SSH in through Google's free IAP tunnel instead.
  - Cloud Run has `--max-instances=1`, so traffic can't scale it up into paid usage.
  - Artifact Registry keeps only the 2 newest images, so storage stays under 0.5 GB.
  - Cloud Build runs on the **default pool** with its default machine. Never pass `--machine-type` or a private worker pool; only the default e2-standard-2 is in the free minutes.
- Don't create Cloud SQL, load balancers, Cloud NAT or static IPs. None of them are free.
- Once a month, check **Billing > Reports** in the console. It should show $0.00.

The web app's `web/Dockerfile` is kept, so the web app can move to Cloud Run later if you want everything on GCP.

Install the [gcloud CLI](https://cloud.google.com/sdk/docs/install) first. You don't need Docker on your computer: Cloud Build builds the API image in Google Cloud. Commands assume a Mac/Linux shell.

## 1. Project, billing and budget alert

```bash
gcloud auth login
gcloud projects create repwise-<something-unique>
gcloud config set project repwise-<something-unique>
gcloud config set compute/region us-central1
gcloud config set compute/zone us-central1-a
```

In the console: **Billing** > link the project to your billing account (this is where the card goes). Then **Billing > Budgets & alerts** > create a budget of **$1** with alert thresholds at 1%, 50% and 100%, so you get an email the moment anything costs money.

```bash
gcloud services enable run.googleapis.com compute.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com iap.googleapis.com \
  cloudbuild.googleapis.com
```

## 2. Database VM

```bash
# Let VMs without a public IP reach Google services (needed to pull the Postgres image).
gcloud compute networks subnets update default --region=us-central1 --enable-private-ip-google-access

# The free VM: e2-micro, Container-Optimized OS (Docker preinstalled), standard disk, no public IP.
gcloud compute instances create repwise-db \
  --machine-type=e2-micro \
  --image-family=cos-stable --image-project=cos-cloud \
  --boot-disk-size=30GB --boot-disk-type=pd-standard \
  --no-address --tags=repwise-db

# Allow SSH only through Google's IAP tunnel.
gcloud compute firewall-rules create allow-iap-ssh \
  --network=default --allow=tcp:22 --source-ranges=35.235.240.0/20 --target-tags=repwise-db

# Allow Postgres only from inside the VPC (where Cloud Run connects from). Never from the internet.
gcloud compute firewall-rules create allow-postgres-internal \
  --network=default --allow=tcp:5432 --source-ranges=10.128.0.0/9 --target-tags=repwise-db
```

Pick a long random password (`openssl rand -hex 24`) and keep it handy. Then SSH in and start Postgres:

```bash
gcloud compute ssh repwise-db --tunnel-through-iap

# On the VM:
docker run -d --name postgres --restart=always \
  -e POSTGRES_USER=repwise -e POSTGRES_DB=repwise \
  -e POSTGRES_PASSWORD='<your password>' \
  -v /mnt/stateful_partition/pgdata:/var/lib/postgresql/data \
  -p 5432:5432 \
  mirror.gcr.io/library/postgres:17
docker logs postgres | tail -3     # should end with "database system is ready to accept connections"
exit
```

`mirror.gcr.io` is Google's copy of Docker Hub, reachable without a public IP. `/mnt/stateful_partition` keeps the data across reboots.

Note the VM's internal IP:

```bash
gcloud compute instances describe repwise-db --format='value(networkInterfaces[0].networkIP)'
```

## 3. Image registry

```bash
gcloud artifacts repositories create repwise --repository-format=docker --location=us-central1
gcloud artifacts repositories set-cleanup-policies repwise --location=us-central1 \
  --policy=<(echo '[{"name":"keep-2","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":2}},
                    {"name":"delete-old","action":{"type":"Delete"},"condition":{"olderThan":"1d"}}]')
```

## 4. Secrets

```bash
printf 'postgresql://repwise:<your password>@<internal IP>:5432/repwise' | \
  gcloud secrets create database-url --data-file=-

# Let Cloud Run's service account read it.
PROJECT_NUMBER=$(gcloud projects describe $(gcloud config get project) --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding database-url \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role=roles/secretmanager.secretAccessor
```

## 5. API on Cloud Run

From the repo root. `gcloud builds submit` uploads the `api/` folder (minus what `api/.gcloudignore` lists), builds the Dockerfile in Cloud Build and pushes the image to Artifact Registry:

```bash
REG=us-central1-docker.pkg.dev/$(gcloud config get project)/repwise
gcloud builds submit ./api --tag=$REG/api --region=us-central1

gcloud run deploy repwise-api --image=$REG/api \
  --allow-unauthenticated \
  --network=default --subnet=default --vpc-egress=private-ranges-only \
  --set-secrets=DATABASE_URL=database-url:latest \
  --set-env-vars=CORS_ORIGINS=http://localhost:3000 \
  --max-instances=1
```

`--network/--subnet` (Direct VPC egress) is how Cloud Run reaches the VM's internal IP. `--max-instances=1` keeps it inside the free tier. The container runs migrations on start, then serves.

**Add a spend cap on Cloud Run** (console > **Billing > Budgets & alerts > Create budget**): pick *Spend cap enforcement*, scope it to this project and the Cloud Run service, amount $1. If it's ever reached, Cloud Run pauses instead of billing more. Spend caps don't exist for Compute Engine, which is why the VM settings in step 2 must be exactly as written.

Check it: open `<API URL>/health` and you should see `{"status":"ok"}`.

## 6. Web on Vercel

Your Vercel project `repwise` is already linked to this repo. In Vercel, open **repwise > Settings**:

1. **Build and Deployment > Root Directory** must be `web`.
2. **Environment Variables** (optional): the web app forwards `/api/...` requests to the live Cloud Run URL by default (see `web/next.config.ts`). Only if your API URL is different, add `API_URL` = the API URL from step 5 (no trailing slash) for Production and Preview, then redeploy the latest `main` deployment.
3. Nothing else to set: `NEXT_PUBLIC_API_URL` is no longer used.
4. **Deployment Protection**: if visitors are asked to log in to Vercel, set Vercel Authentication to apply to preview deployments only, so the production URL is public.

Every push to `main` redeploys the web app automatically, and every pull request gets a preview link.

## 7. Connect them

The browser only talks to the Vercel site, which forwards `/api/...` to Cloud Run on the server side, so CORS is not needed for the live site. It is still worth allowing your Vercel URL in case you call the API directly:

```bash
gcloud run services update repwise-api \
  --update-env-vars=CORS_ORIGINS='http://localhost:3000,https://<your-app>.vercel.app'
```

Open your Vercel URL. It should say **API is up**.

## Redeploying

The web app redeploys on its own. For the API, from the repo root on `main`:

```bash
REG=us-central1-docker.pkg.dev/$(gcloud config get project)/repwise
gcloud builds submit ./api --tag=$REG/api --region=us-central1
gcloud run deploy repwise-api --image=$REG/api --region=us-central1
```

Leaving out the other flags keeps every existing setting (scaling, secrets, network). The container applies new migrations when it starts. Automating this from GitHub Actions comes in a later milestone.

## Optional: turn on the AI coach's write-up

The coach works without this, using its rule engine for free. The Anthropic API has **no free tier**, so this is the one part of RepWise that can cost money. Only do it if you accept that, and cap it first:

1. In the [Anthropic Console](https://console.anthropic.com), buy the smallest credit amount and set a low **monthly spend limit** (Settings > Limits). Credits are prepaid, so you can never be billed more than you bought.
2. Create an API key and store it as a secret (paste the key when asked, it is not saved in your shell history):

```bash
read -s KEY && printf '%s' "$KEY" | gcloud secrets create anthropic-api-key --data-file=- && unset KEY
gcloud secrets add-iam-policy-binding anthropic-api-key \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role=roles/secretmanager.secretAccessor
gcloud run services update repwise-api --region=us-central1 \
  --update-secrets=ANTHROPIC_API_KEY=anthropic-api-key:latest
```

To make each report cheaper, also add `--update-env-vars=COACH_MODEL=claude-haiku-5-5`. To switch the AI off again: `gcloud run services update repwise-api --region=us-central1 --remove-secrets=ANTHROPIC_API_KEY`.
