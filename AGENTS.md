# Zenobase Web

Backend: [zenobase/zenobase](https://github.com/zenobase/zenobase).

## Testing

- Install with `pnpm install --frozen-lockfile`.
- `pnpm test:e2e` runs Playwright against a mocked backend (`e2e/fixtures/`), not the real API. Any request without a mock, and any console error, fails the test.
- `pnpm test:e2e:screenshots` compares golden images (`e2e/screenshots/`) and needs Docker: the browser runs in Playwright's Linux image so images match CI. After an intended visual change, run it with `--update-snapshots` and commit the PNGs.

## Formatting

After the last edit, run `pnpm lint:fix`; `pnpm lint` only reports. In a worktree under `.claude/worktrees/`, Biome may reject the nested `biome.json`; then run `npx biome check --write <changed-files>` instead.

## Deployment

Merging to `main` deploys the app to production. Infra changes in `infra/` are deployed by hand with `./deploy.sh` (`pulumi up` on the `prod` stack) before merging. Account-level AWS resources and the Auth0 tenant docs live in [zenobase-infra](https://github.com/zenobase/zenobase-infra), also applied by hand. Never run `./deploy.sh`, `pulumi up` or the Deploy workflow yourself.

## Git

`main` requires signed commits and rejects force pushes. Work on a branch and open a pull request against `main`.
