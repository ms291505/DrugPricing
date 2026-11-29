# DrugPricing in production

The project owner verified this setup on the Pi and in the Cloudflare dashboard on November 29, 2026. Agents never access the Pi. When diagnosing production, ask the owner to check the specific service or setting. The Pi, nginx, and `cloudflared` are shared with other services, so changing any of them can affect those services.

## How a request reaches the app

1. The browser loads `drugpricing.mikesteiner.info` and sends API requests to paths under `/api/` on the same origin. Production requests therefore need no CORS permission.
2. Cloudflare routes the whole hostname through a published application configured in the dashboard. The route uses the default settings, has no path filter, and points to `http://localhost:8089`. On the Pi, the `cloudflared` service runs the tunnel with token authentication and automatic updates disabled. It receives updates through apt. Its default `info` log level omits individual requests.
3. The DrugPricing nginx server block listens on port 8089 for that hostname. It serves files from `/var/www/DrugPricing`. For client routes, `try_files $uri $uri/ /index.html` lets React handle the URL. For `/api/`, nginx proxies to `http://localhost:5000/api/`, preserving the path prefix.
4. Kestrel listens on IPv4 and IPv6 loopback only (`127.0.0.1` and `::1`). Port 5000 comes from the ASP.NET default. The production settings contain no `Urls` or `Kestrel` override.

Cloudflare rate-limits the API. Bot Fight Mode is enabled and the Free plan has no per-path bypass, so automated API clients and uptime checks may receive a challenge.

## Compression and caching

The owner observed these encodings for the same responses at successive hops.

| Response | Kestrel to nginx | nginx through the tunnel | Cloudflare to browser |
| --- | --- | --- | --- |
| Labeler list (`/api/fda-products/labelers`) | 728 KB uncompressed | 728 KB uncompressed | Brotli |
| JavaScript bundle | Served by nginx | 1.64 MB uncompressed | Brotli |
| `index.html` | Served by nginx | gzip | Brotli |

The API has no response compression middleware. In `/etc/nginx/nginx.conf`, gzip is enabled and the defaults for `gzip_types` and `gzip_proxied` are in effect. Only HTML gets compressed at nginx. Cloudflare uses its default compression settings, so browser transfer sizes hide the full cost of sending search results through the tunnel.

The DrugPricing nginx block sets neither `expires` nor `add_header`. Cloudflare has no Cache Rules and uses its default extension-based caching. The owner saw `DYNAMIC` for HTML and API responses and a cache `HIT` for a JavaScript asset. Assets carry `Cache-Control: max-age=14400` from Cloudflare’s four-hour browser cache default. API responses carry no cache-control header.

A missing JavaScript chunk also matches the nginx fallback. The browser receives HTML with status 200, and Cloudflare caches that HTML under the JavaScript URL. This affects open tabs that request a chunk removed by a deploy.

## Host and API service

DrugPricing runs on a Raspberry Pi 4 Model B (Rev 1.2), aarch64, with Debian 13 (trixie) and the America/New_York time zone. The verified versions were nginx 1.26.3, cloudflared 2026.11.2, .NET runtime 10.0.9, and Node 22.23.5 for the client build. PostgreSQL 17.12 runs locally as `postgresql@17-main`.

The systemd unit at `/etc/systemd/system/drugpricing.service` runs as `ghrunner` from `/home/ghrunner/apps/drugpricing`. It launches `server.dll` in that directory with `/home/ghrunner/.dotnet/dotnet`. The unit starts after `network.target` and `postgresql.service`, uses SIGINT to stop the API, and sets an always-restart policy with a ten-second delay.

The unit supplies `ASPNETCORE_ENVIRONMENT`, `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`. The deployed `appsettings.json` accepts all hosts behind nginx and survives deploys. The repository copy has an obsolete host setting. Service logs go to journald under the identifier `drugpricing`, with Debian’s default retention. The owner can inspect them with `journalctl -u drugpricing`.

## What a deploy replaces

A push to `main` triggers the [deploy workflow](../.github/workflows/deploy.yml). The runner service `actions.runner.ms291505-DrugPricing.self-hosted` runs as `ghrunner` from `/home/ghrunner/actions-runner-drugpricing`.

- The workflow syncs `etl/` to `/home/ghrunner/apps/drugpricing-etl/` and deletes files absent from the source.
- Before building the client, it copies `.env.production` from `/home/ghrunner/config/drugpricing-client/`. Vite embeds the API base path from `VITE_API_URL` at build time. The workflow syncs the build to the nginx document root and deletes old assets.
- It publishes the .NET server into the API working directory, excluding `appsettings.json` from the sync. The only sudo permission the runner needs or has is passwordless execution of `/usr/bin/systemctl restart drugpricing`.

## Daily data load

The `ghrunner` cron entry is `0 6 * * * /home/ghrunner/scripts/drugpricing-etl.sh`. At 06:00 Eastern every day, the wrapper enters the deployed ETL directory and copies in the canonical environment file from `/home/ghrunner/config/drugpricing-etl/.env.prod`. The canonical copy is outside the sync destination. The wrapper creates `venv/`, installs `requirements.txt`, and runs `python -m drug_pricing_etl prod --nadac --fda`. Each run writes a separate log at `/home/ghrunner/apps/logs/drugpricing/etl/etl-<YYYYmmdd-HHMMSS>.log`.

NADAC selection switches to the new Wednesday update at noon Eastern. Wednesday’s 06:00 run therefore reloads the previous update. Thursday at 06:00 is the first scheduled attempt for the new one. If CMS publishes late, the next daily run tries again. Each regular run also reloads the FDA directory. The wrapper and cron entry live on the Pi.
