# Deploying Repwise to Google Cloud

Everything runs in one GCP project in **us-central1**, using the Always Free tier:

| Piece | Where | Free tier |
|---|---|---|
| Web (Next.js) | Cloud Run service `repwise-web` | 2M requests/month across Cloud Run |
| API (FastAPI) | Cloud Run service `repwise-api` | same |
| Database (Postgres 17) | Docker on an e2-micro VM `repwise-db` | 1 e2-micro + 30 GB standard disk in us-west1, us-central1 or us-east1 |
| Docker images | Artifact Registry | 0.5 GB storage |
| DB password, DB URL | Secret Manager | 6 secret versions |

## Costs to watch

- **A billing account is required** even for the free tier. New accounts get a free trial credit.
- **Set a budget alert first** (step 1). It costs nothing and emails you before anything gets expensive.
- **The VM's disk must be "Standard persistent disk".** The console's default ("Balanced") is not free (about $3/month for 30 GB).
- **The VM gets no external IP.** An external IPv4 costs about $3.65/month. Without one, you SSH in through Google's IAP tunnel and the VM pulls images over Private Google Access (both free).
- **Artifact Registry** is free up to 0.5 GB. Each deploy adds an image, so the cleanup policy in step 3 deletes old ones.
- Use only the three free regions above. Everything below uses us-central1.

Install the [gcloud CLI](https://cloud.google.com/sdk/docs/install) and Docker first. Commands assume a Mac/Linux shell.

## 1. Project, billing and budget alert

```bash
gcloud auth login
gcloud projects create repwise-<something-unique>
gcloud config set project repwise-<something-unique>
gcloud config set compute/region us-central1
gcloud config set compute/zone us-central1-a
```

In the console: **Billing** > link the project to your billing account, then **Billing > Budgets & alerts** > create a budget of $1 with email alerts.

```bash
gcloud services enable run.googleapis.com compute.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com iap.googleapis.com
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
  --policy=<(echo '[{"name":"keep-3","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":3}},
                    {"name":"delete-old","action":{"type":"Delete"},"condition":{"olderThan":"1d"}}]')
gcloud auth configure-docker us-central1-docker.pkg.dev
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

From the repo root (on an Apple Silicon Mac keep `--platform linux/amd64`):

```bash
REG=us-central1-docker.pkg.dev/$(gcloud config get project)/repwise
docker build --platform linux/amd64 -t $REG/api ./api && docker push $REG/api

gcloud run deploy repwise-api --image=$REG/api \
  --allow-unauthenticated \
  --network=default --subnet=default --vpc-egress=private-ranges-only \
  --set-secrets=DATABASE_URL=database-url:latest \
  --set-env-vars=CORS_ORIGINS=http://localhost:3000 \
  --max-instances=2
```

`--network/--subnet` (Direct VPC egress) is how Cloud Run reaches the VM's internal IP. `--max-instances=2` caps how far it can scale (and cost). The container runs migrations on start, then serves.

Check it: open `<API URL>/health` and you should see `{"status":"ok"}`.

## 6. Web on Cloud Run

`NEXT_PUBLIC_API_URL` is baked in at build time, so pass the API URL from step 5:

```bash
docker build --platform linux/amd64 \
  --build-arg NEXT_PUBLIC_API_URL=<API URL> \
  -t $REG/web ./web && docker push $REG/web

gcloud run deploy repwise-web --image=$REG/web --allow-unauthenticated --max-instances=2
```

## 7. Connect them

```bash
gcloud run services update repwise-api \
  --update-env-vars=CORS_ORIGINS='http://localhost:3000,<WEB URL>'
```

Open the web URL. It should say **API is up**.

## Redeploying

Repeat the `docker build`, `docker push` and `gcloud run deploy` lines for whichever service changed. Automating this from GitHub Actions comes in a later milestone.
