#!/bin/sh
set -eu

if [ -z "${LAN_IP:-}" ]; then
  export LAN_IP="$(hostname -I | awk '{print $1}')"
fi
if [ -z "$LAN_IP" ]; then
  export LAN_IP=localhost
fi

exec docker compose -f docker-compose.yml -f docker-compose.dev.yml "$@"