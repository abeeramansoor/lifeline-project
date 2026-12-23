# LifeLine PWA verification

## Test environment

The checks used Node.js 24.22.3, Vite 7.3.8, and desktop Chromium 156.0.8078.79 on Debian Linux. The production frontend build ran on loopback with the existing Express API and an isolated MongoDB database containing synthetic records. A second local test served the same frontend build over HTTPS using a temporary certificate trusted by the test browser. The Pixel 7 and iPhone 13 layouts were emulated in Chromium. The iPhone layout check used the Chromium engine.

## Results

| Environment | Case | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| Automated build | Production output | Emit the manifest, icons, generated worker, and hashed JS/CSS | Build succeeded and the generated precache integrity values matched the emitted bytes | PASS |
| Desktop Chromium, loopback | Manifest and icons | Serve the manifest and PNG icons and resolve launch URLs within scope | HTTP 200, LifeLine name and short name, launch URL and scope at the app base, standalone mode, theme `#a11731`, background `#faf7f7`, and decoded PNG sizes 192 × 192 and 512 × 512 | PASS |
| Desktop Chromium, local HTTPS | Installability and launch | Detect an installable production build, install it, and launch it | Chromium reported zero installability errors. Installation and launch succeeded via the DevTools Protocol in an isolated persistent profile | PASS |
| Desktop Chromium, local HTTPS | Native menu or address-bar controls | Browser chrome offers the expected controls and completes user-driven installation | Headless automation exercised installation via the protocol. Browser chrome and its install dialog were unavailable for manual testing | NOT VERIFIED |
| Desktop Chromium, root and `/bakhsh/` builds | Worker scope, installation and activation | Register and activate under the configured frontend base | The worker controlled the launch page and the nested build kept cached files inside its scope | PASS |
| Desktop Chromium | Static caching and offline behavior | Cache only the build allowlist and make the public launch shell available offline | Cache Storage matched the exact build list. Offline launch worked, while donor search reported a network error and protected content stayed unavailable | PASS |
| Desktop Chromium, two local builds | Update and cleanup | Wait for activation, reload once on request, preserve other tabs and unrelated caches | The old worker stayed active after a mismatched shell was rejected. A valid update waited for **Reload to update**, reloaded that tab once, and removed the old cache for that scope | PASS |
| Desktop Chromium with an actual local API and synthetic records | Privacy | Keep authentication, private profile, contact requests, consented donor phone, notifications, and support data out of Cache Storage | The signed-in responses came from the network and the cache stayed limited to the public build list. Offline requests for the account, consented phone, and notifications failed | PASS |
| Desktop Chromium with desktop, Pixel 7, and iPhone 13 viewport profiles | Installation guidance and layout | Show all three device instructions, including when a prompt is unavailable, without horizontal overflow | Manual guidance remained visible, the native button was absent in the no-event case, and the page fit all tested widths | PASS |
| Desktop Chromium, simulated install events | Install button | Capture the offered prompt, open it only on click, and leave manual help after dismissal or failure | A synthetic event captured before navigation displayed the button. Acceptance, dismissal, and rejection were exercised. Subsequent events left the button hidden for that page session | PASS |
| Desktop Chromium, automated keyboard interaction | Enable Alerts | Explain in-app alerts without requesting browser permission or subscribing | The disclosure opened via keyboard. Permission state stayed unchanged, the permission and subscription calls were unused, and no subscription existed | PASS |
| Physical Android device | Chrome installation and standalone use | Install via Chrome and launch from the Android home screen | No physical Android device was available | NOT VERIFIED |
| Physical iPhone | Safari installation and standalone use | Add via the Safari Share menu and launch from the iPhone home screen | No physical iPhone or Safari installation was available | NOT VERIFIED |
| Live production origin | HTTPS deployment | Serve the matching build over valid public HTTPS and activate a same-origin worker | The repository documents the intended Nginx/HTTPS setup but supplies no live application URL for verification. Production installation remains blocked pending an HTTPS deployment URL | NOT VERIFIED |

The server regression suite passed all 102 tests. The local HTTPS check used a test certificate, and the secure deployment still requires a public certificate valid for the production host.

## Repeat on physical devices and production

1. Open the deployed HTTPS URL in a fresh Chrome profile on desktop and Android and in Safari on iPhone. Confirm that the certificate is trusted and that the manifest, icon URLs, and service worker script return HTTP 200.
2. Follow **Install help** and use the actual browser controls. On Android and iPhone, launch LifeLine from the home screen. Confirm the name, icon, launch URL, and usable layout.
3. In browser developer tools or remote inspection, verify worker scope and compare Cache Storage before and after testing signed-in flows with approved synthetic accounts. Check that the cache contains only the public build files.
4. Go offline and reopen the launch URL. Verify that API-dependent workflows report a connection failure. Repeat after shipping an approved subsequent build to check the update control and old-cache cleanup.

## Physical device checklist

**Android Chrome — NOT VERIFIED.** **iPhone Safari — NOT VERIFIED.** Use actual devices against an authorized HTTPS staging origin with synthetic accounts and requests. Before testing, record the device model, OS version, browser version, date, URL/build, and tester. Mark each check PASS, FAIL or NOT VERIFIED and attach evidence for failures without including personal data or secrets.

| Check | Android Chrome | iPhone Safari |
| --- | --- | --- |
| Secure access and installation | Confirm HTTPS without a warning. Open Install help, use Chrome's installation control, and launch from the home screen. | Confirm HTTPS without a warning. Open Install help, use Share → Add to Home Screen, and launch from the home screen. |
| Icon, scope and session | Confirm LifeLine label, droplet icon, launch URL, installed display, session persistence after reopening, and protected pages requiring sign-in after logout. | Repeat in standalone mode. Check Safari and the home-screen app separately for session behavior. |
| Registration and profile | Register a synthetic requester and check validation. Use an authorized test donor to edit visibility, read cooldown and verify that the pending self-check disclaimer appears. | Repeat on Safari and in installed mode where applicable. |
| Blood requests and search | Create and view a notice with a Pakistan-time deadline. Check search filters and pagination. Confirm an overdue notice leaves public views at the deadline and appears expired in owner history after the job runs. | Repeat and verify date entry, rendered Pakistan time and the expired badge. |
| Contact and alerts | Use two synthetic accounts to request consent. Confirm private phone disclosure only after consent and loss of linked access after expiry. Check in-app notifications and confirm Enable Alerts requests no push permission. | Repeat, including session switching, alerts disclosure and unavailable linked contact. |
| Support, layout and inputs | Submit and view a synthetic ticket. Check narrow navigation, tables, error and retry states, touch targets, keyboard, zoom and confirmation flows. Use a test admin where authorized to check moderation and support. | Repeat with Safari touch and keyboard, including safe areas and navigation in standalone mode. |
| Updates and cache | Verify update notice and older cache cleanup after a new staging build. Inspect Cache Storage through Chrome remote debugging. | Repeat update and offline launch checks. Use Safari Web Inspector on a connected Mac where available. |
