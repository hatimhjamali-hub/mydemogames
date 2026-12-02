#!/usr/bin/env bash
# Sends the committed games to the server and restarts the small web server that shows them.
# Usage: deploy/deploy.sh SERVER_IP
set -euo pipefail

server="${1:?Usage: deploy.sh SERVER_IP}"
key_file="$HOME/.ssh/hakim_ed25519"
ssh_options=(-o ConnectTimeout=30 -o ConnectionAttempts=3 -o ServerAliveInterval=15 -o ServerAliveCountMax=4)
cd "$(git rev-parse --show-toplevel)"

# Only committed files go. The server copy is replaced whole, so removed files do not linger.
git ls-files | tar -cf - -T - |
  ssh "${ssh_options[@]}" -i "$key_file" "hakim@$server" '
    rm -rf /opt/hakim/mydemogames.new && mkdir -p /opt/hakim/mydemogames.new &&
    tar -xf - -C /opt/hakim/mydemogames.new &&
    rm -rf /opt/hakim/mydemogames && mv /opt/hakim/mydemogames.new /opt/hakim/mydemogames'

ssh "${ssh_options[@]}" -i "$key_file" "hakim@$server" '
  set -e
  cd /opt/hakim/mydemogames/deploy
  docker compose up -d --build --remove-orphans
  docker image prune -f >/dev/null
  # The Medina Caddy reads this fixed folder (a mounted folder that gets replaced would go stale).
  mkdir -p /opt/hakim/caddy-sites && cp /opt/hakim/mydemogames/deploy/sites.caddy /opt/hakim/caddy-sites/mydemogames.caddy
  cd /opt/hakim/deploy && docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
  docker compose -f /opt/hakim/mydemogames/deploy/docker-compose.yml ps'
