#!/bin/sh
set -eu

case "${PORT:-}" in
    ''|*[!0-9]*) echo 'PORT must be a TCP port.' >&2; exit 1 ;;
esac
if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    echo 'PORT must be between 1 and 65535.' >&2
    exit 1
fi

# Only accept an HTTP(S) origin, since this value becomes an nginx directive.
API_UPSTREAM_URL=${API_UPSTREAM_URL%/}
if ! printf '%s' "$API_UPSTREAM_URL" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]+)?$' ||
    [ "$(printf '%s' "$API_UPSTREAM_URL" | tr -d '\r\n')" != "$API_UPSTREAM_URL" ]; then
    echo 'API_UPSTREAM_URL must be an HTTP(S) origin without a path or credentials.' >&2
    exit 1
fi
export API_UPSTREAM_URL

config=$(mktemp /tmp/k-id-nginx.XXXXXX)
envsubst '${PORT} ${API_UPSTREAM_URL}' < /etc/nginx/k-id.conf.template > "$config"
exec nginx -c "$config" -g 'daemon off;'
