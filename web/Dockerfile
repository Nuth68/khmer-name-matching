#
# React production build served by nginx. nginx also proxies /api to NestJS so
# the browser only ever talks to a single origin.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime
ENV PORT=80 API_UPSTREAM_URL=http://backend:3000
COPY nginx.conf /etc/nginx/k-id.conf.template
COPY start-nginx.sh /usr/local/bin/start-nginx
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=6 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1

ENTRYPOINT []
CMD ["sh", "/usr/local/bin/start-nginx"]
