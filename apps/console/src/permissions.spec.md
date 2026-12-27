| Permission                                   | owner | admin | developer | reader |
| -------------------------------------------- | ----- | ----- | --------- | ------ |
| `heimdall.users.read`                        | yes   | yes   | yes       | yes    |
| `heimdall.users.create`, `.write`, `.delete` | yes   | yes   | no        | no     |
| `heimdall.groups.write`                      | yes   | yes   | no        | no     |
| `heimdall.members.read`                      | yes   | yes   | yes       | yes    |
| `heimdall.members.write`                     | yes   | yes   | no        | no     |
| `heimdall.owner.transfer`                    | yes   | no    | no        | no     |
| `heimdall.config.read`                       | yes   | yes   | yes       | yes    |
| `heimdall.config.write`                      | yes   | yes   | no        | no     |
| `heimdall.providers.read` | yes | yes | yes | yes |
| `heimdall.keys.read`                         | yes   | yes   | yes       | yes    |
| `heimdall.keys.write`                        | yes   | yes   | yes       | no     |

| Permission             | owner | admin | developer | reader |
| ---------------------- | ----- | ----- | --------- | ------ |
| `odin.settings.read`   | yes   | yes   | yes       | yes    |
| `odin.settings.write`  | yes   | yes   | no        | no     |
| `odin.resources.write` | yes   | no    | no        | no     |
| `odin.documents.write` | yes   | yes   | no        | no     |
| `odin.events.read`     | yes   | yes   | yes       | yes    |
| `odin.webhooks.read`   | yes   | yes   | yes       | yes    |
| `odin.webhooks.write`  | yes   | yes   | yes       | no     |
| `odin.alerts.read`     | yes   | yes   | yes       | yes    |
| `odin.alerts.write`    | yes   | yes   | no        | no     |

| Permission                                                                                      | owner | admin | developer | reader |
| ----------------------------------------------------------------------------------------------- | ----- | ----- | --------- | ------ |
| `huginn.catalog.read`, `huginn.usage.read`, `huginn.ceilings.read`, `huginn.jobs.read`          | yes   | yes   | yes       | yes    |
| `huginn.names.write`, `huginn.route.override`, `huginn.route.any_model`                         | yes   | yes   | yes       | no     |
| `huginn.providers.write`, `huginn.models.write`, `huginn.guards.write`, `huginn.ceilings.write` | yes   | yes   | no        | no     |

| Permission                                                                         | owner | admin | developer | reader |
| ---------------------------------------------------------------------------------- | ----- | ----- | --------- | ------ |
| `saga.traces.read`, `saga.config.read`                                             | yes   | yes   | yes       | yes    |
| `saga.content.read`                                                                | yes   | yes   | yes       | no     |
| `saga.scores.write`                                                                | yes   | yes   | yes       | no     |
| `saga.evals.write` (datasets, experiments, judges, prompts, score configs, queues) | yes   | yes   | yes       | no     |
| `saga.share`                                                                       | yes   | yes   | yes       | no     |
| `saga.config.write` (masks, alert rules)                                           | yes   | yes   | no        | no     |
| `saga.export`                                                                      | yes   | yes   | no        | no     |

| Permission                                    | owner | admin | developer | reader |
| --------------------------------------------- | ----- | ----- | --------- | ------ |
| `muninn.spaces.read`, `muninn.shared.read`    | yes   | yes   | yes       | yes    |
| `muninn.shared.write`                         | yes   | yes   | yes       | no     |
| `muninn.shared.manage`, `muninn.config.write` | yes   | yes   | no        | no     |
| `muninn.content.read`                         | yes   | no    | no        | no     |
