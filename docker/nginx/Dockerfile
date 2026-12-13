FROM ghcr.io/nginx/nginx-unprivileged:1.30.9-alpine AS production
USER root
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
USER nginx
