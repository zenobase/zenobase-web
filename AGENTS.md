# Zenobase Web

TypeScript / Vue 3 / Vuetify SPA, built with Vite. Backend: [zenobase/zenobase](https://github.com/zenobase/zenobase). See [README.md](README.md).

## Build and test

- Node.js version in `.nvmrc`; pnpm version pinned in `package.json` (`packageManager`). Install with `pnpm install --frozen-lockfile`.
- `pnpm typecheck` checks the app and the e2e specs.
- `pnpm test` runs Vitest unit tests (in the `America/Los_Angeles` time zone). Update snapshots with `pnpm test --update` and review the diffs.
- `pnpm test:e2e` builds the app and runs Playwright specs in `e2e/` against a mocked backend (fixtures in `e2e/fixtures/`); unmocked requests and console errors fail a test. First run: `pnpm exec playwright install chromium`.
- CI runs lint, typecheck, unit tests and e2e tests on pull requests.

## Formatting

After the last edit, run `pnpm lint:fix` (`biome check --write .`). `pnpm lint` only reports. In a worktree under `.claude/worktrees/`, Biome may reject the nested `biome.json`; then run `npx biome check --write <changed-files>` instead. The pre-commit hook runs `pnpm lint` and `pnpm typecheck`.

## Running and deployment

`./run.sh` builds and starts the app in a local container. Merging to `main` deploys it: the Build workflow uploads the assets to S3, then the Deploy workflow points CloudFront at them. Infra changes in `infra/` (Pulumi, with a mandatory policy pack in `infra/policy/`) are deployed by hand with `./deploy.sh` before merging; never run `./deploy.sh`, `pulumi up` or the Deploy workflow yourself.

## Git

`main` requires signed commits and rejects force pushes. Work on a branch and open a pull request against `main`.
