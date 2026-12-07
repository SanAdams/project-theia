# IAM and lifecycle policies

Paste-ready JSON for the production AWS setup. Step-by-step console instructions: [docs/deploy/RUNBOOK.md](../../docs/deploy/RUNBOOK.md).

| File | What it is | Card |
| ---- | ---------- | ---- |
| `task-role.json` | Permissions for `snapscan-task-role`: Rekognition DetectLabels/DetectText, read/write `crops/*`, read/list `barcodes/` | A3 |
| `task-role-trust.json` | Trust for `snapscan-task-role` (and `snapscan-execution-role`): ECS tasks only | A3 |
| `github-deploy-trust.json` | Trust for `snapscan-github-deploy-role`: GitHub OIDC, `master` of `SanAdams/snap-and-scan` only | C2 |
| `github-deploy-role.json` | Permissions for `snapscan-github-deploy-role`: push to `snapscan-backend`, register a task definition, update the Express service, pass the two task roles to ECS | C2 |
| `s3-lifecycle.json` | Bucket lifecycle: expire `crops/` after 1 day (barcodes are kept) | A1 |
| `ecr-lifecycle.json` | Repository lifecycle: keep the last 10 images | A2 |

`snapscan-execution-role` uses the AWS-managed `AmazonECSTaskExecutionRolePolicy`, so it has no permissions file here.

## Placeholders

Replace before pasting into the console. Never commit real values; the repo is public.

- `<ACCOUNT_ID>`: your 12-digit AWS account ID
- `<BUCKET>`: the bucket name from A1

The region `us-west-2` is written out in full.

## Open items (VERIFY IN CONSOLE)

- `ecs:DescribeExpressGatewayService` (Sid `DescribeExpressServiceVERIFYINCONSOLE`) is on `"*"` because nobody has checked its
  resource type yet. It's read-only.
- An update may also need `iam:PassRole` on the Express infrastructure role. Not included yet; see RUNBOOK.md, L3.
- `UpdateExpressService` covers `service/default/*` until the service exists. L3 narrows it to the exact service ARN.
