# Deploying LeeTKOB

One Linux VM (Ubuntu 22.04/24.04, 2 GB RAM is enough) with a public IP and ports 80 and 443
open. Everything runs in Docker: `web`, `worker`, `caddy` from `docker-compose.yml`, and one
short-lived `leetkob-sandbox` container per test run.

## Once

```bash
curl -fsSL https://get.docker.com | sh
git clone https://github.com/datkrb/LeeTKOB.git && cd LeeTKOB
cp deploy/env.example .env && nano .env   # fill in, never commit
```

`.env` on the VM holds:

| Variable | Value |
|---|---|
| `DOMAIN` | a name pointing at the VM; without one, `<ip>.sslip.io` (e.g. `34.1.2.3.sslip.io`) |
| `LLM_API_KEY` | the team's Gemini key, from a project with a spending cap (README) |
| `LLM_MAX_USD_PER_LAB` | the app's own cap per lab (default 1) |
| `TOKEN_ADMIN` | a long random string (`openssl rand -hex 24`): the admin token is not public |
| `TOKEN_TA_A` … `TOKEN_STU3` | optional; empty keeps the demo tokens listed in PA3.md |

## Every deploy

```bash
sh deploy/deploy.sh
```

It pulls `main` (or the tag given as `$1`), builds the sandbox image and the app, and restarts
the stack. The database lives in the `data` volume and survives restarts.

## Check

```bash
docker compose ps                    # web, worker, caddy: running
docker compose logs -f worker        # one line per judged job
curl -s https://$DOMAIN/api/labs     # 401 problem+json: the server answers
```

The worker's model key is visible only to the worker container (`docker compose config` shows
where each variable goes). The sandbox containers get no environment, no mount and no network.
