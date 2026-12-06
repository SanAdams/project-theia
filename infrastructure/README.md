# Infrastructure

## Local development: IAM user policy

For running the backend on your machine. Create an IAM user in your AWS account and attach this policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["rekognition:DetectLabels", "rekognition:DetectText"],
      "Resource": "*"
    }
  ]
}
```

The pipeline calls DetectLabels (to find boxes) and then DetectText (per box), so it needs both.

Then generate an access key for that user and add the credentials to `backend/.env`.

## Regions

Use **us-west-2** (`AWS_REGION=us-west-2` in `backend/.env`), the same region as production. The code falls back to
`us-east-1` if `AWS_REGION` is unset.

## Production (ECS Express Mode)

The deployed backend doesn't use an IAM user or access keys. It runs with IAM roles:

- [policies/](policies/): paste-ready JSON for the task role, the GitHub deploy role (OIDC), and the S3 and ECR lifecycle rules.
- [docs/deploy/RUNBOOK.md](../docs/deploy/RUNBOOK.md): step-by-step console instructions for creating them.
