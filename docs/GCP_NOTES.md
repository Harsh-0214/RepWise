# Google Cloud notes (for understanding and interviews)

Repwise currently runs on **Render (API) and Neon (database)**, because they're free with no credit card. The API is a plain Docker image, so it can move to Google Cloud (GCP) without code changes. This page explains how it would run on GCP, in plain language, so you understand the pieces and can discuss them in interviews. The step-by-step setup is in [DEPLOY_GCP.md](DEPLOY_GCP.md).

## The big picture

```
Browser ──▶ Vercel (Next.js web app)
              │  HTTPS
              ▼
        Cloud Run (FastAPI API, a Docker container)
              │  private network (no public internet)
              ▼
        Compute Engine VM (Postgres in Docker)
```

## Each piece, in one paragraph

**Cloud Run** runs a Docker container and gives it an HTTPS URL. You don't manage servers: Google starts containers when requests come in and scales down to zero when idle, so you pay only for request time. Chosen because the API is already a Docker image and the free tier covers 2 million requests a month.

**Compute Engine (VM)** is a plain Linux virtual machine. Ours is an `e2-micro`, the one size that's free forever in three US regions. It runs Postgres in a Docker container. Chosen over Cloud SQL (Google's managed Postgres) because Cloud SQL has no free tier.

**VPC and firewall rules.** A VPC is your private network inside Google Cloud. The VM has no public IP, so the internet can't reach it at all. Firewall rules allow only two things in: Postgres (port 5432) from inside the VPC, and SSH from Google's IAP range.

**Direct VPC egress** lets Cloud Run send traffic into the VPC. That's how the API reaches the database's private IP (`--network` and `--subnet` on `gcloud run deploy`).

**IAP (Identity-Aware Proxy) tunnel.** Since the VM has no public IP, `gcloud compute ssh --tunnel-through-iap` connects through Google, which checks your Google login first. Safer than opening SSH to the internet, and free.

**Artifact Registry** stores Docker images. You `docker push` the API image there, and Cloud Run pulls it from there. A cleanup policy keeps only the newest 2 images so storage stays free.

**Secret Manager** stores the database URL (which contains the password) encrypted. Cloud Run reads it at startup and passes it to the app as the `DATABASE_URL` environment variable, so the password is never in the code or in the deploy command.

**IAM and service accounts.** IAM decides who can do what. A service account is an identity for software rather than a person. Cloud Run runs as the project's default compute service account, and we gave that account exactly one extra permission: read the `database-url` secret (`roles/secretmanager.secretAccessor`). Granting only what's needed is called *least privilege*.

**Billing and budgets.** GCP needs a card on file even for the free tier. A budget alert emails you when spending passes a threshold ($1 here). It only warns you; it doesn't stop anything, so the deploy settings themselves keep usage free.

## Likely interview questions

**1. Why Cloud Run instead of a VM or Kubernetes for the API?**
The API is a stateless container, and Cloud Run runs containers with no servers to manage, automatic HTTPS, and scale to zero. A VM means patching and running the process yourself. GKE is powerful but too much setup and cost for one small service.

**2. Why is the database on a VM and not on Cloud Run?**
Cloud Run containers are stateless and can be stopped at any time, so data written inside them would be lost. A database needs a persistent disk, and a VM has one.

**3. Why not Cloud SQL?**
Cloud SQL is the better choice for production: automatic backups, failover and patching. But it has no free tier. For a portfolio app, Postgres on the free VM costs $0, and I can switch later by changing only `DATABASE_URL`, because the app just needs a Postgres connection string.

**4. How does the API connect to the database securely?**
Over the private network. The VM has no public IP, and the firewall allows port 5432 only from inside the VPC. Cloud Run reaches it through Direct VPC egress. The password lives in Secret Manager, not in code.

**5. How do you handle secrets?**
Locally they come from a git-ignored `.env` file. In production they're in Secret Manager, injected as environment variables at startup. Only the Cloud Run service account can read them, and the app never logs them.

**6. What happens when traffic spikes?**
Cloud Run starts more container instances automatically. I capped it at 1 instance to stay free; for real traffic I'd raise `--max-instances`. The database would be the bottleneck first, so I'd add connection pooling and move to Cloud SQL.

**7. What is a cold start and does it affect you?**
When Cloud Run has scaled to zero, the first request waits a second or two while a container starts. It's fine for this app. If it mattered, setting `--min-instances=1` keeps one container warm, but that costs money.

**8. How do you deploy a new version?**
Build the Docker image, push it to Artifact Registry, and run `gcloud run deploy`. Cloud Run creates a new *revision* and switches traffic to it only once it's healthy. Rolling back means sending traffic back to the previous revision. Migrations run on container start.

**9. How do you keep costs at zero?**
I stay inside the Always Free limits: an e2-micro in us-central1, a standard disk, no external IP, max 1 Cloud Run instance, and a registry cleanup policy. A $1 budget alert emails me if anything ever costs money.

**10. How would you back up the database?**
A scheduled `pg_dump` from the VM to a Cloud Storage bucket, which has a small free tier. With Cloud SQL, automatic backups and point-in-time recovery come built in.

## On your resume

Only claim GCP for what actually runs there. While the API is on Render, an honest line is: *"Containerized the FastAPI backend with Docker and deployed it to the cloud with CI on GitHub Actions."* If you later follow DEPLOY_GCP.md, you can say *"Deployed the FastAPI backend on Google Cloud (Cloud Run, Compute Engine, Artifact Registry, Secret Manager) with Docker."* Interviewers often ask to see the console or the deploy steps, so the claim needs to be real.
