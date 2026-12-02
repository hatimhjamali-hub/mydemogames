# The demo games are plain files, served by a tiny Caddy. Build context is the repo root.
FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY . /srv/demogames
