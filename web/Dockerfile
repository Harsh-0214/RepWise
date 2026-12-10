# Optional image for running the web app on Cloud Run. The app is hosted on Vercel, which doesn't use this. Two
# stages: build with all dev tools, then run with only the small standalone server Next.js produces.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# NEXT_PUBLIC_ values are baked into the browser bundle at build time, so pass the API URL here:
#   docker build --build-arg NEXT_PUBLIC_API_URL=https://repwise-api-xxxx.run.app .
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Cloud Run sends traffic to $PORT (8080 by default); the standalone server reads PORT itself.
ENV HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
