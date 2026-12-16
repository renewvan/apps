# notifier

The hub's alert pusher ([hub ADR 0041](https://github.com/renewvan/hub/blob/main/docs/adr/0041-alerts-are-pushed-from-the-hub-through-self-hosted-ntfy.md)).
It reads the bus, runs the core alert rules (`@renewvan/core/alerts`, the same copy the dashboard and
the phone run) plus two camera rules, and posts each alert to the hub's self-hosted ntfy, which the
phones subscribe to. Shipped as `ghcr.io/renewvan/notifier` from the same `v*` tag as the dashboard,
pinned in the hub's `docker-compose.yml`.

## What it pushes

| Alert               | When                                             | ntfy                                                 |
| ------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| Tank alarm          | a reporting tank's `alarm_state` is `alarm`      | priority 4; cleared (`/clear`) when it resolves      |
| Starter battery low | the starter battery reports low                  | priority 3; cleared when it resolves                 |
| Camera unreachable  | `reachable` false for 2 minutes                  | priority 2; a quiet "back" message replaces it       |
| Person at <camera>  | a new Detection, armed, 60 s cooldown per camera | priority 4, the snapshot attached, taps open Frigate |

Never pushed: the Demo van, `motion`, and the link alerts (hub connection, Tailscale), which each
phone raises about its own link. The armed switch (`renewvan/hub/armed`, default armed) gates the
person alert only. Each alert is one ntfy sequence id, so its update or clear lands on the same
notification. What was pushed is kept in `STATE_PATH`, so a restart re-sends nothing.

The rules are `src/rules.ts` (pure, tested in `rules.test.ts`); `src/main.ts` is the wiring.

## Configuration

| Variable                         | Default                 |                                                     |
| -------------------------------- | ----------------------- | --------------------------------------------------- |
| `MQTT_HOST`, `MQTT_PORT`         | `mosquitto`, `1883`     | the hub broker                                      |
| `MQTT_USERNAME`, `MQTT_PASSWORD` |                         | the `notifier` account (read-only)                  |
| `NTFY_URL`, `NTFY_TOPIC`         | `http://ntfy`, `alerts` |                                                     |
| `NTFY_TOKEN`                     | required                | the publish token                                   |
| `FRIGATE_URL`                    | `http://frigate:5000`   | where the Detection snapshot is fetched             |
| `HUB_URL`                        | none                    | the hub as a phone reaches it, for the Frigate link |
| `STATE_PATH`                     | `/data/state.json`      |                                                     |

## Commands

```bash
pnpm --filter notifier test
pnpm --filter notifier typecheck
pnpm --filter notifier build      # dist/main.js, one file with every dependency
docker build -f notifier/Dockerfile .   # from the workspace root
```
