# Infrastructure

The Pulumi program in this directory manages the following AWS resources:

- CloudFront, serves the web app from S3
- S3 bucket for storing web app assets

The following AWS resources are shared with the backend, and are not managed by Pulumi:

- Route 53, manages DNS records for \*.zenobase.com
- CloudTrail, captures an audit trail of account activity
- GuardDuty, detects potential threats
- AWS Config, detects policy violations
- AWS User Notifications, sends alerts for GuardDuty and AWS Config
- S3 buckets for storing OpenSearch snapshots, and CloudTrail and AWS Config records

## Prerequisites

- AWS account with CLI configured
- Pulumi (`brew install pulumi`) with a Pulumi Cloud account
- Node.js (see `../.nvmrc`) and pnpm (`npm install -g pnpm`; the version is pinned in `package.json`)

## AWS: GitHub OIDC Identity Provider

Create a GitHub OIDC provider (once per AWS account) so GitHub Actions can assume AWS roles without long-lived credentials. Skip if already created for another project.

```sh
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
```

## AWS: ACM Certificate

Check for an existing certificate:

```sh
aws acm list-certificates --region us-east-1
```

If none exists, request one:

```sh
aws acm request-certificate \
  --domain-name zenobase.com \
  --subject-alternative-names "*.zenobase.com" \
  --validation-method DNS \
  --region us-east-1
```

Complete DNS validation by adding the CNAME/ALIAS records shown in the output. Note the certificate ARN for Pulumi config.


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

1. Run `pulumi up` to create all infrastructure (S3 bucket, CloudFront distribution, GitHub Actions IAM role).
2. Set GitHub Actions variables:
   ```sh
   gh variable set AWS_ROLE_ARN --body "$(pulumi stack output githubActionsRoleArn)"
   gh variable set AWS_REGION --body "us-east-1"
   gh variable set S3_BUCKET --body "$(pulumi stack output bucketName)"
   ```
3. Create the `prod` GitHub environment, limited to `main`, and store a Pulumi access token in it. The role only trusts jobs running in it.
   ```sh
   gh api -X PUT repos/zenobase/zenobase-web/environments/prod --input - <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
   gh api -X POST repos/zenobase/zenobase-web/environments/prod/deployment-branch-policies -f name=main -f type=branch
   gh secret set PULUMI_ACCESS_TOKEN --env prod
   ```
4. Create a DNS CNAME record pointing `zenobase.com` to the CloudFront distribution (`pulumi stack output domainName`).
5. Push to `main` to trigger the CI workflow (builds and uploads to S3).
