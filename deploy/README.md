# Deploy and recover LeeTKOB

Use Linux with Docker Engine and Compose, one web process and one worker process.
The only public listeners are Caddy on TCP 80/443. Point a DNS name at the public address
before starting Caddy. Keep that address stable throughout marking.

## Configuration

| Environment | Configuration |
| --- | --- |
| Local development | Node 22.13+, SQLite at `data/leetkob.db`. Set process variables or pass a private `--env-file`. See [names](../.env.example). |
| CI | Test doubles for model calls in unit, contract and browser tests. The separate eval job uses its own project secret. |
| VM | A private `.env` from [env.example](env.example), optional `.env.host` overrides and optional `.env.provider` for a dedicated key. Choose the [semantic provider](providers.md) and set both rates and the cap. |
| Marking | Run `node deploy/create-access.mjs` once in a private checkout. Transfer only `.env.marking` to the VM and keep `ACCESS.md` for the private submission. Use mode 600. The server reconciles existing accounts when it starts. |

Keep secrets outside the Docker build and Git. Set `COMPOSE_PROJECT_NAME=leetkob-pa5`
for every PA5 release directory. The VM uses a dedicated data volume. Keep one worker
process with `JUDGE_CONCURRENCY=2`. It runs sandboxes concurrently and serializes model
spend per lab. The worker alone gets the provider configuration and the host Docker socket.
The sandbox receives neither. Do not expose the database or the model service publicly.

## Deploy a release

In the release checkout with the above configuration, once the requested tag is available, run

```sh
sh deploy/deploy.sh pa5
```

For a reviewed local commit, export an archive without Git credentials or untracked files

```sh
git archive --format=tar.gz -o release.tar.gz HEAD
```

Transfer it over SSH. Extract into a new private directory on the host, link the host's
environment files there and run `sh deploy/deploy.sh --snapshot`. The archive contains the
Git commit in `deploy/revision` through export substitution. A plain file copy has no stamp
and is rejected. Add `--prepare` after the ref or snapshot flag to start web and worker
while leaving the public proxy unchanged. Run preparation on a separate Compose project
when the existing web service must stay unaffected.

The script validates Compose and the selected provider, builds the matching sandbox and both
application images, and waits for the services. Inspect the full SHA with
`curl -fsS https://3.106.166.85.sslip.io/version` and compare against `git rev-parse HEAD`.
Check [the app](https://3.106.166.85.sslip.io/app), [operations](https://3.106.166.85.sslip.io/ops)
and a test submission. Avoid printing expanded Compose configuration.

### Marking host: shared proxy

Since 18 December the marking VM also serves another site through the PA5 Caddy container.
Its configuration is mounted from the older release directory `c4c39c9…` on that host and is
not in this repository. Keep that directory. For every upgrade or rollback on this host, run

```sh
sh deploy/deploy.sh --snapshot --prepare
```

It replaces web and worker only. Caddy keeps running and finds the new web container by its
service name. Without `--prepare`, Compose recreates Caddy from this repository's definition
and the other site goes offline.

## Rollback

Wait for active jobs to finish and take an SQLite online backup before a risky upgrade.
Keep the previous release directory, the matching private configuration and the Compose
project name. In that directory, run `sh deploy/deploy.sh --snapshot` again, or run
`sh deploy/deploy.sh <previous-PA5-SHA>` in a checkout with the commit available.
On the marking host add `--prepare` in both cases.
Verify the previous SHA, access, queue and a known lab. Never remove the data volume.

For the initial PA4 cutover the original stack and data volume are separate. To return to it,
stop the PA5 proxy, set the current DNS name in the old deployment and recreate its proxy
with `docker compose up -d --no-deps caddy` from the old checkout. Confirm the HTTPS app
and the previous lab. PA4 has no PA5 version endpoint or appeal support. Keep PA5 data
intact for a return to service. A rollback to PA4 does not meet the PA5 marking requirement.
The [local upgrade and rollback check](../docs/evidence/pa5/rollback.txt) used the same
volume across versions to exercise compatibility with legacy labs.
