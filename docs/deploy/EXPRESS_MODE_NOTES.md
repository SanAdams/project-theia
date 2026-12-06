It is available in us-west-2
Yes, it can be 8000

CPU/Memory combinations are available
Yes, you can do plain environment variables. It lets you type key value pairs while using the service in the console.
All those IAM roles are able to be created
Min 0 is allowed
Will have to see what the url looks like after creation.
It can be /health
Scenario 1: If you updated the Image Tag (Recommended)
The "Application URL" looked like this: https://ag-2b97a70421a545179ae8859a6d13cd5e.ecs.us-west-2.on.aws/ After I created it
If your new image has a new unique tag (e.g., a version number or a git commit SHA), you must point your service's task definition to the new image URI and update the service

aws ecs update-service \
--cluster <your-cluster-name> \
--service <your-service-name> \
--task-definition <your-new-task-definition-arn-or-family>

Scenario 2: If you reused the same tag (e.g., latest)

If you pushed a new container image to ECR but kept the exact same tag (like latest), Amazon ECS won't automatically notice the change because the image URI string remains identical.

aws ecs update-service \
--cluster <your-cluster-name> \
--service <your-service-name> \
--force-new-deployment

Hopefully that explains it. :D

## Deploy command (confirmed from AWS docs)

The two `aws ecs update-service` scenarios above are superseded. Express Mode services have their own command family
(`create-`/`update-express-gateway-service`), and the service runs from a task definition. A deploy is three steps:

1. `aws ecs describe-task-definition`: read the service's current task definition.
2. `aws ecs register-task-definition`: register a new revision with the image changed to `:<sha>`.
3. Point the service at the new revision:

```bash
aws ecs update-express-gateway-service \
    --service-arn arn:aws:ecs:us-west-2:<ACCOUNT_ID>:service/default/<service-name> \
    --task-definition-arn arn:aws:ecs:us-west-2:<ACCOUNT_ID>:task-definition/<family>:<revision>
```

- Service ARNs look like `service/default/<name>`, so Express services live in the `default` cluster.
- IAM: `ecs:UpdateExpressGatewayService` takes a required `service` resource type (Service Authorization Reference), so the
  deploy role can be scoped to the service ARN. Condition keys include `ecs:task-definition` and `ecs:cluster`.
- Still open: whether the update also needs `iam:PassRole` on the infrastructure role (the "Dependent actions" column).
