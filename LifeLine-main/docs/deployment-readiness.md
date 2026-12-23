# LifeLine production deployment checks

**Production HTTPS and cron are NOT VERIFIED.** The checkout contains no live domain, Nginx site configuration, installed crontab, or server access details. The following steps are for an authorized operator on the approved VPS. Local tests and a local HTTPS test certificate do not establish the state of that VPS.

## Blood request expiry

LifeLine compares each request's UTC deadline with the current instant. The one-shot job persists `expired` and its transition time for open, unhidden requests at or past their deadline. Manual closure and fulfilment remain separate states. Hidden records remain under moderation. The job needs no user session and sends no notifications or operator AuditLog entries. Its timestamped output reports the number of records modified or a generic failure. Failed runs exit nonzero.

Public queries exclude overdue notices immediately. A successful cron run persists the terminal state afterward. Linked contact creation, acceptance and phone disclosure continue to require an open, public notice with a future deadline.

1. Deploy the backend using the existing Node 24 setup. Start it normally so it creates the model indexes, including the expiry index. Use the approved app service account and verify access to the intended MongoDB database.
2. From the checkout, run `npm --prefix server run expire:requests` once in the authorized environment. The script reads `server/.env` if present or inherits the current process environment. Verify the database target before running it. The command persists changes.
3. Provision a private writable directory for the log and lock. Use the existing restricted production configuration and rotate the job log. Install the following entry in the app service account's crontab. Replace every bracketed path with the corresponding absolute path on that machine. Node must be the same supported installation used by the API. If the API obtains secrets from a systemd environment file unavailable to cron, have the operator provide an equivalent protected Node-compatible environment file and adjust the `--env-file-if-exists` argument. Credentials belong in the protected file.

   ```cron
   */5 * * * * ( cd <checkout>/server && /usr/bin/flock -n <private-run-dir>/expire-requests.lock <node-24-path> --env-file-if-exists=.env src/jobs/expireBloodRequests.js ) >> <private-log-dir>/expire-requests.log 2>&1
   ```

4. Check the resulting entry with `crontab -l` as the service account. Verify at least two scheduled executions and watch for errors or skipped intervals. The default five-minute interval governs persistence latency after the deadline. Adjust the first field for the approved operational cadence. `flock` skips overlapping local runs, and the MongoDB update is conditional even if started by another process.
5. In an isolated staging database, record a notice with a near-future deadline. Verify it is active before the deadline, inaccessible publicly at the deadline, and stored as expired after cron. Confirm the owner keeps its history, manual terminal and hidden records are untouched, and a repeated run reports zero modifications for the same notice.

## HTTPS checks for the approved live origin

| Check | Repository evidence | On-host verification |
| --- | --- | --- |
| Domain and certificates | Architecture specifies a single Nginx origin with Let's Encrypt/Certbot. There is no configured live host in the checkout. | Confirm the approved DNS A/AAAA records resolve to the intended VPS. Obtain a certificate for the approved hostname using the chosen Certbot challenge. Check hostname, chain, and expiry from a separate client. |
| HTTP redirect | Nginx redirect is a deployment responsibility. | Configure HTTP to redirect to the canonical HTTPS hostname while supporting the configured certificate challenge. Confirm paths survive the redirect. |
| Same-origin API and proxy | The frontend uses relative `/api` URLs. Express defaults to loopback and trusts loopback proxies in production. | Serve the Vite build with SPA fallback for app routes. Proxy `/api/` to the loopback Express listener, preserving the prefix. Set forwarded scheme from Nginx and set `X-Forwarded-For` from `$remote_addr` so client input cannot supply the trusted address. Confirm direct API and database ports are inaccessible from outside. |
| Cookies, sessions and CSRF | Production config requires an HTTPS `APP_ORIGIN` and strong `JWT_SECRET`. Cookies have Secure in production, plus HttpOnly, SameSite=Lax and Path=/api. State-changing calls check the exact Origin. No cross-origin access is configured. | Set `NODE_ENV=production`, the exact public HTTPS origin, and a strong secret via private configuration. Sign in with a staging account, inspect cookie flags without recording its value, verify same-origin writes and reject foreign Origin writes. Verify logout clears the cookie and an expired session is rejected. |
| Static files and PWA | The worker registers on secure origins, validates build assets and bypasses private APIs. | Serve the matching manifest, icons, worker and compiled assets. Allow worker revalidation, verify MIME types and scope, and inspect Cache Storage after private workflows. Private API responses must bypass shared caching. |
| Renewal and deployment hygiene | No renewal timer, Nginx process configuration or production secret file is supplied in the checkout. | Confirm the renewal timer and successful reload hook. Run an authorized renewal dry run. Check secret file ownership, process restart behavior, logs, backups and firewall boundaries. |

On the approved host, run `sudo nginx -t` before an authorized reload. Check `sudo certbot certificates` and `sudo certbot renew --dry-run`. From a separate client, set `PILOT_HOST` to the approved hostname and run:

```sh
curl -fsSI "http://${PILOT_HOST}/install"
curl -fsS "https://${PILOT_HOST}/api/health"
curl -fsSI "https://${PILOT_HOST}/manifest.webmanifest"
curl -fsSI "https://${PILOT_HOST}/service-worker.js"
openssl s_client -connect "${PILOT_HOST}:443" -servername "${PILOT_HOST}" \
  -verify_hostname "${PILOT_HOST}" -verify_return_error </dev/null
```

Record the redirect location, health response, worker headers and certificate verification. Follow the [physical device checklist](pwa-testing.md#physical-device-checklist) with staging fixtures before launch.
