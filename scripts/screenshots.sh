#!/usr/bin/env bash
# Runs the screenshot tests with the browser in Playwright's Linux Docker image, so baselines match CI on any host.
# Extra arguments go to `playwright test`, e.g. --update-snapshots.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('@playwright/test/package.json').version")
port=${PLAYWRIGHT_SERVER_PORT:-3333}
name=zenobase-playwright-$version

if [ -z "$(docker ps -q --filter "name=^${name}$")" ]; then
	docker run -d --rm --init --name "$name" --platform linux/amd64 -p "127.0.0.1:$port:$port" \
		--workdir /home/pwuser --user pwuser "mcr.microsoft.com/playwright:v$version-noble" \
		npx -y "playwright@$version" run-server --port "$port" --host 0.0.0.0 >/dev/null
	echo "Started $name; stop it with: docker stop $name"
fi

for _ in $(seq 120); do
	curl -s -o /dev/null "http://127.0.0.1:$port/" && break
	sleep 1
done

PLAYWRIGHT_SERVER_PORT=$port exec playwright test --config playwright.screenshots.config.ts "$@"
