FROM node:24-alpine AS development
WORKDIR /app
COPY package*.json ./
# OverlayFS peut maintenir brièvement le binaire esbuild occupé (ETXTBSY).
# Une seconde installation propre rend le build reproductible sur ces hôtes.
RUN npm install || (sleep 2 && npm install)
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install || (sleep 2 && npm install)
COPY . .
ARG VITE_DEMO_MODE=false
ENV VITE_DEMO_MODE=$VITE_DEMO_MODE
ENV NODE_OPTIONS=--max-old-space-size=512
RUN npm run build

FROM ghcr.io/nginx/nginx-unprivileged:1.30.9-alpine AS production
USER root
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
USER nginx
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
