# Zenobase Web

TypeScript / Vue.js SPA frontend for [zenobase](https://github.com/zenobase/zenobase/), deployed to [zenobase.com](https://zenobase.com/).

## Getting Started

1. Check out and run [the backend](https://github.com/zenobase/zenobase/) with Docker Compose
2. Install Node.js (see `.nvmrc`) and pnpm (`npm install -g pnpm`; the version is pinned in `package.json`)
3. Run `pnpm install` to install dependencies
4. Run `pnpm dev` to start a dev server at http://localhost:5173
5. `./run.sh` serves a full build at http://localhost:8080

## Development

- Check your code with `pnpm lint`, `pnpm typecheck`, and `pnpm test`; a pre-commit hook runs the first two checks automatically
- Run the end-to-end tests with `pnpm test:e2e` (first time: `pnpm exec playwright install chromium`). They build the app, serve it with `vite preview`, and run [Playwright](https://playwright.dev/) specs from [e2e/](./e2e/) against a mocked backend (JSON fixtures in `e2e/fixtures/`); any request that isn't mocked, or any console error, fails the test
- `pnpm test:e2e:coverage` also writes the e2e coverage to `coverage-e2e/lcov.info`; CI uploads it to Codecov under the `e2e` flag, separate from the unit tests' `frontend` flag
- Pushing to `main` triggers GitHub Actions workflows that run all checks, build the app, upload the assets to S3, update the CloudFront distribution, and invalidate the CloudFront cache
- Changes to [infra/](./infra/) must be deployed first by running `./deploy.sh` locally, which runs `pulumi up` with the compliance [policy pack](./infra/policy/) enforced (`webOriginPath` can be left blank)
