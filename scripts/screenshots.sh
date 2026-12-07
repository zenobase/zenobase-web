#!/usr/bin/env bash
# Runs the screenshot tests with the browser in Playwright's Linux Docker image, so baselines match CI on any host.
# Extra arguments go to `playwright test`, e.g. --update-snapshots.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('@playwright/test/package.json').version")
port=${PLAYWRIGHT_SERVER_PORT:-3333}
name=zenobase-playwright-$version

# A random path keeps other local clients, such as web pages, from driving the server's browser.
if [ -z "$(docker ps -q --filter "name=^${name}$")" ]; then
	secret=$(openssl rand -hex 16)
	docker run -d --rm --init --name "$name" --label "secret=$secret" --platform linux/amd64 -p "127.0.0.1:$port:$port" \
		--workdir /home/pwuser --user pwuser "mcr.microsoft.com/playwright:v$version-noble" \
		npx -y "playwright@$version" run-server --port "$port" --host 0.0.0.0 --path "/$secret" >/dev/null
	echo "Started $name; stop it with: docker stop $name"
fi
secret=$(docker inspect -f '{{index .Config.Labels "secret"}}' "$name")

for _ in $(seq 120); do
	curl -s -o /dev/null "http://127.0.0.1:$port/" && break
	sleep 1
done

PLAYWRIGHT_WS_ENDPOINT=ws://127.0.0.1:$port/$secret exec playwright test --config playwright.screenshots.config.ts "$@"
