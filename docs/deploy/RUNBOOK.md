# AWS console runbook

Step-by-step console instructions for the "You" cards in [TASKS.md](TASKS.md): **A1 → A2 → A3 → C2 → L2 → L3 → L4**.
The paste-ready JSON lives in [infrastructure/policies/](../../infrastructure/policies/).

- **Region:** every step is in **us-west-2 (Oregon)**, including Amplify (the app is `snap-and-scan`). Check the region picker (top right) before each step. IAM is global, so the picker doesn't matter there.
- **Placeholders:** replace these before you paste. Never commit the real values; the repo is public.

  | Placeholder    | What it is                                    | Where it comes from |
  | -------------- | --------------------------------------------- | ------------------- |
  | `<ACCOUNT_ID>` | Your 12-digit AWS account ID                  | Account menu (top right) |
  | `<BUCKET>`     | The S3 bucket name                            | A1 |
  | `<SHA>`        | A commit SHA tag in ECR                       | L1 |
  | `<AMPLIFY_URL>`| e.g. `https://master.xxxx.amplifyapp.com`, no trailing slash | Amplify console |
  | `<SERVICE_URL>`| The Express Mode application URL, no trailing slash | L2 |
  | `<SERVICE_ARN>`| `arn:aws:ecs:us-west-2:<ACCOUNT_ID>:service/default/<name>` | L2 |

- **VERIFY IN CONSOLE** marks details nobody has confirmed yet. When you confirm one, write the answer in
  [EXPRESS_MODE_NOTES.md](EXPRESS_MODE_NOTES.md) and fix this file.
- Console labels change over time. If a button name doesn't match, look for the closest one.

> **Before you start:** the P2 notes mention an Express Mode service that was created while testing. Go to
> ECS → Clusters → `default` → Services in us-west-2. If a test service is still running, delete it so it stops costing money.

## Values to record

Keep these in a private note (not in the repo). Later steps need them.

| Value                        | Recorded in | Used in |
| ---------------------------- | ----------- | ------- |
| Bucket name                  | A1          | A3, L2  |
| ECR repository URI           | A2          | L2      |
| `snapscan-task-role` ARN        | A3          | L2      |
| `snapscan-execution-role` ARN   | A3          | L2      |
| Infrastructure role ARN      | A3 or L2    | L2      |
| OIDC provider ARN            | C2          | (check) |
| `snapscan-github-deploy-role` ARN | C2        | C2 repo variable |
| Service URL                  | L2          | L4, L5  |
| Service ARN                  | L2          | L3      |
| Task definition family name  | L2          | L3 (optional tightening) |

---

## A1 · S3 bucket and barcodes

1. **S3 → Create bucket.**
   - Bucket type: **General purpose**. Region: **us-west-2**.
   - Name: `snapscan-images-<something unique>` (bucket names are global, so add a suffix).
   - Object Ownership: **ACLs disabled** (default).
   - **Block all public access: ON** (default). Leave all four boxes ticked.
   - Versioning: **Disable** (default). Encryption: **SSE-S3** (default).
   - **Create bucket.**
2. **Lifecycle rule** (open the bucket → **Management** → **Create lifecycle rule**):
   - Name: `expire-crops-after-1-day`.
   - Scope: **Limit the scope using filters** → Prefix: `crops/`. Make sure it is *not* "apply to all objects": barcodes must never expire.
   - Actions: tick **Expire current versions of objects** → **1** day.
   - **Create rule.**
   - CLI alternative (CloudShell, after uploading [s3-lifecycle.json](../../infrastructure/policies/s3-lifecycle.json)):
     `aws s3api put-bucket-lifecycle-configuration --bucket <BUCKET> --lifecycle-configuration file://s3-lifecycle.json`
3. **Upload barcodes:** **Objects** → **Create folder** `barcodes` → open it → **Upload** → **Add files** → select every PNG in
   `backend/static/barcodes/` (about 530 files) → **Upload**. Upload the files themselves, not the folder, so the keys come out
   as `barcodes/<cic>.png` and not `barcodes/barcodes/...`.
4. **Spot-check:** the object `barcodes/00000001.png` exists. Optional count in CloudShell:
   `aws s3 ls s3://<BUCKET>/barcodes/ | wc -l` (about 530).

**Record:** bucket name.

## A2 · ECR repository

1. **ECR → Private registry → Repositories → Create repository.**
   - Name: `snapscan-backend`.
   - Image tag mutability: **Mutable** (default). Re-running the workflow on the same commit pushes the same `:<sha>` tag
     again, and with Immutable that push would fail.
   - Encryption: AES-256 (default). **Create.**
2. **Lifecycle policy:** open `snapscan-backend` → **Lifecycle Policy** (left menu or Actions) → **Create rule**:
   - Priority `1`, description "Keep the last 10 images", Image status **Any**, Match criteria **Image count more than** `10` → **Save**.
   - Or edit as JSON and paste [ecr-lifecycle.json](../../infrastructure/policies/ecr-lifecycle.json).

**Record:** repository URI (`<ACCOUNT_ID>.dkr.ecr.us-west-2.amazonaws.com/snapscan-backend`).

## A3 · IAM roles

### snapscan-task-role (what the app may do)

1. **IAM → Roles → Create role → Custom trust policy** → paste
   [task-role-trust.json](../../infrastructure/policies/task-role-trust.json) → **Next**.
2. Skip adding permissions → **Next** → Role name `snapscan-task-role` → **Create role**.
3. Open the role → **Add permissions → Create inline policy → JSON** → paste
   [task-role.json](../../infrastructure/policies/task-role.json) with `<BUCKET>` replaced (3 places) → **Next** →
   name `snapscan-task-permissions` → **Create policy**.

The policy allows Rekognition DetectLabels/DetectText, read/write on `crops/*`, and read/list on `barcodes/`. Nothing else in the
bucket. In particular, nothing under `eval-data/` (card A7).

### snapscan-execution-role (lets ECS pull the image and write logs)

1. **IAM → Roles → Create role → AWS service** → Service: **Elastic Container Service** → Use case:
   **Elastic Container Service Task** → **Next**. This sets the same trust as task-role-trust.json.
2. Attach **AmazonECSTaskExecutionRolePolicy** only → **Next** → name `snapscan-execution-role` → **Create role**.

### Express Mode infrastructure role

Express Mode needs a third role that lets ECS manage the load balancer, networking and scaling for you.

- **Easiest:** create it from the L2 service form. The form offers to create the roles (P2 notes). Record its ARN then.
- **VERIFY IN CONSOLE:** the exact role and managed-policy names. AWS's docs example uses the role name
  `ecsInfrastructureRoleForExpressServices`. If you create it by hand: **Create role → AWS service → Elastic Container Service**
  → pick the Express Mode / infrastructure use case → accept the AWS-managed policy it suggests.

**Record:** all three role ARNs.

## C2 · Connect GitHub to AWS (OIDC)

1. **IAM → Identity providers → Add provider → OpenID Connect.**
   - Provider URL: `https://token.actions.githubusercontent.com`
   - Audience: `sts.amazonaws.com`
   - **Add provider.** Record its ARN. It should be `arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com`.
2. **IAM → Roles → Create role → Custom trust policy** → paste
   [github-deploy-trust.json](../../infrastructure/policies/github-deploy-trust.json) with `<ACCOUNT_ID>` replaced.
   It only trusts the `master` branch of `SanAdams/snap-and-scan`, so PRs and forks can't assume it. **Next.**
3. Skip permissions → name `snapscan-github-deploy-role` → **Create role**.
4. Open it → **Add permissions → Create inline policy → JSON** → paste
   [github-deploy-role.json](../../infrastructure/policies/github-deploy-role.json) with `<ACCOUNT_ID>` replaced (4 places) →
   name `snapscan-github-deploy-permissions` → **Create policy**.
   - The PassRole statement names `snapscan-task-role` and `snapscan-execution-role`, so do A3 first.
   - `UpdateExpressService` covers any service in the `default` cluster for now. L3 narrows it to your one service.
5. **GitHub → repo → Settings → Secrets and variables → Actions → Variables tab → New repository variable**:
   - `AWS_REGION` = `us-west-2`
   - `AWS_DEPLOY_ROLE_ARN` = the `snapscan-github-deploy-role` ARN
   - `ECR_REPOSITORY` = `snapscan-backend`
   - Leave `ECS_SERVICE_ARN` **unset** for now (L3 sets it).

**Record:** OIDC provider ARN, deploy role ARN.

## L2 · Create the Express Mode service

Needs: L1 (an image tagged `:<SHA>` in ECR), A1, A3, A4 (the API key).

1. **ECS → Express Mode → Create** (region us-west-2).
2. Settings:

   | Field | Value |
   | ----- | ----- |
   | Image URI | `<ACCOUNT_ID>.dkr.ecr.us-west-2.amazonaws.com/snapscan-backend:<SHA>` |
   | Container port | `8000` |
   | Health check path | `/health` (VERIFY IN CONSOLE: the form's default, in case it resets) |
   | CPU / memory | 1 vCPU / 2 GB (VERIFY IN CONSOLE: confirm the combo is offered) |
   | Task role | `snapscan-task-role` |
   | Execution role | `snapscan-execution-role` |
   | Infrastructure role | from A3, or let the form create it |
   | Autoscaling | min `1`, max `2` (caps runaway cost) |

3. Environment variables (plain key/value):

   ```text
   AWS_REGION=us-west-2
   IMAGES_BUCKET=<BUCKET>
   ENABLE_DEBUG_IMAGES=false
   PRESIGNED_URL_TTL=3600
   ALLOWED_ORIGINS=<AMPLIFY_URL>
   API_KEY=<key from A4>
   ```

4. **Create**, then wait until the service shows healthy.
5. Check: `curl <SERVICE_URL>/health` → `{"status":"ok"}`.
   The URL looks like `https://ag-<id>.ecs.us-west-2.on.aws`.
6. **Log retention:** CloudWatch → Log groups → the service's log group (VERIFY IN CONSOLE: its name; open the service's
   Logs/Configuration tab to find it) → **Actions → Edit retention setting** → **30 days**.

**Record:** service URL, service ARN (`arn:aws:ecs:us-west-2:<ACCOUNT_ID>:service/default/<name>`), and the task definition
family name (on the service's task definition, the part before `:<revision>`).

## L3 · Turn on automatic deploys

How a deploy works (confirmed from the AWS docs, see EXPRESS_MODE_NOTES.md): the workflow
1. reads the service's current task definition (`describe-task-definition`),
2. registers a new revision with the image changed to `:<SHA>` (`register-task-definition`),
3. points the service at it: `aws ecs update-express-gateway-service --service-arn <SERVICE_ARN> --task-definition-arn <new revision ARN>`.

Steps:

1. **Narrow the deploy role** (IAM → `snapscan-github-deploy-role` → the inline policy → Edit):
   - In `UpdateExpressService`, replace `service/default/*` with your exact `<SERVICE_ARN>`.
   - Optional, tighter: add a condition so only your task definition family can be deployed:

     ```json
     "Condition": {
       "ArnLike": {
         "ecs:task-definition": "arn:aws:ecs:us-west-2:<ACCOUNT_ID>:task-definition/<FAMILY>:*"
       }
     }
     ```
2. GitHub repo variable `ECS_SERVICE_ARN` = `<SERVICE_ARN>`.
3. **GitHub → Actions → backend workflow → Run workflow** on `master`.
4. ECS console → the service → Deployments shows a new deployment with the `:<SHA>` image, and the service is healthy afterwards.

**If the deploy step fails with AccessDenied:**
- **VERIFY IN CONSOLE:** an update may also need `iam:PassRole` on the **infrastructure role** (the "Dependent actions" column of
  `UpdateExpressGatewayService` in the Service Authorization Reference). If the error names the infrastructure role, add a
  PassRole statement for that role's ARN with `iam:PassedToService` = `ecs.amazonaws.com`. Update
  github-deploy-role.json in the repo to match.
- If the error names `ecs:DescribeExpressGatewayService`, check which resource type it takes and adjust that statement.

## L4 · Point the Amplify site at the backend

1. Confirm **A6** is done: the Amplify URL in a private window asks for a password. Don't continue until it does, because the API
   key is about to go into the site's JavaScript.
2. **Amplify → your app → Hosting → Environment variables** (or App settings) → **Manage variables**:

   ```text
   VITE_API_URL=<SERVICE_URL>
   VITE_API_KEY=<key from A4>
   ```
3. Vite bakes these in at build time, so rebuild: **master → Redeploy this version** (or push any commit).
4. Check: the build is green, and the site loads after the password prompt.

Next: L5 (end-to-end and security checks) in TASKS.md.
