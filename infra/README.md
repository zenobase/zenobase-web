# Infrastructure

The Pulumi program in this directory manages the following AWS resources:

- CloudFront, serves the web app from S3
- S3 bucket for storing web app assets

Account-level resources shared with the backend (IAM users and OIDC provider, Route 53 zone, ACM certificate, SES identities, CloudTrail, AWS Config, GuardDuty) are managed in [zenobase-infra](https://github.com/zenobase/zenobase-infra), which also documents the [Auth0 tenant](https://github.com/zenobase/zenobase-infra/tree/main/auth0).

## Prerequisites

- AWS account with CLI configured
- Pulumi (`brew install pulumi`) with a Pulumi Cloud account
- Node.js (see `../.nvmrc`) and pnpm (`npm install -g pnpm`; the version is pinned in `package.json`)

## AWS: Account-level prerequisites

The GitHub OIDC identity provider and the ACM certificate for `zenobase.com` / `*.zenobase.com` are managed in [zenobase-infra](https://github.com/zenobase/zenobase-infra). Get the certificate ARN for Pulumi config from there:

```sh
pulumi stack output certificateArn --stack ejain-zeno/zenobase-infra/prod
```

## Pulumi: Initial Setup

```sh
cd infra
pnpm install
pulumi stack init prod
```

Set the certificate ARN in `Pulumi.prod.yaml`:

```sh
pulumi config set certificateArn <arn>
```


## Bootstrap

1. Run `../deploy.sh` to create all infrastructure (S3 bucket, CloudFront distribution, GitHub Actions IAM roles).
2. Set GitHub Actions variables (the Build workflow has its own role; Deploy and Cleanup share the other):
   ```sh
   gh variable set AWS_ROLE_ARN --body "$(pulumi stack output githubActionsRoleArn)"
   gh variable set AWS_BUILD_ROLE_ARN --body "$(pulumi stack output githubActionsBuildRoleArn)"
   gh variable set AWS_REGION --body "us-east-1"
   gh variable set S3_BUCKET --body "$(pulumi stack output bucketName)"
   ```
3. Create the `prod` GitHub environment, limited to `main`, and store a Pulumi access token in it. The deploy role only trusts jobs running in it; the build role trusts jobs on `main` that have no environment.
   ```sh
   gh api -X PUT repos/zenobase/zenobase-web/environments/prod --input - <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
   gh api -X POST repos/zenobase/zenobase-web/environments/prod/deployment-branch-policies -f name=main -f type=branch
   gh secret set PULUMI_ACCESS_TOKEN --env prod
   ```
4. Create DNS ALIAS records pointing `zenobase.com` and `www.zenobase.com` to the CloudFront distribution (`pulumi stack output domainName`).
5. Push to `main` to trigger the CI workflow (builds and uploads to S3).
