# LifeLine Phase 1 synthetic pilot rehearsal

**Release decision — NOT READY.** Request expiry now persists in MongoDB and is verified locally. Production scheduling and HTTPS, physical-device checks, and the approvals below are still release gates.

## Scenario and scope

The repeatable [browser rehearsal](../client/tests/pilot-rehearsal.mjs) serves the Vite production build and real Express API on loopback. The test creates a UUID-named database on local MongoDB and removes only that database. It uses synthetic accounts throughout. No external delivery is available or exercised.

| Fixtures | Purpose |
| --- | --- |
| Eligible donor with requester capability | Exercises both roles, profile creation, a self-reported donation, an isolated historical confirmed donation fixture, search, consent, notifications, and donor-facing display. |
| Recent donor, incomplete donor, hidden donor, suspended donor | Verify exclusion independently using an active test-only cooldown and separate database records. |
| Newly registered requester and unrelated requester | Exercise public registration, sign-in and sign-out, notice creation, support, consent access and ownership denial. |
| Ordinary administrator | Seeded locally to exercise existing admin routes. No trusted-admin workflow is implemented. |
| Active, fulfilled, overdue, reported and hidden notices | Exercise public and owner views, reporting and moderation. The job persists `expired` for an eligible overdue notice and a second run leaves it alone. |
| Accepted and declined contacts, in-app notifications and a support ticket | Exercise duplicate prevention, consent, recipient isolation, synthetic alerts, and owner-only support replies. |

The mock location and cooldown are fixtures configured through the existing policy interface. They do not represent approval of a real pilot location, a medical interval, or confirmation authority.

## Test results

- Backend suite passed 115 of 115 tests with zero failures or skips, including command execution in three host timezones and expiry API integration.
- The local cron-style entry point ran successfully through `flock`. The production-mode session suite passed all 10 checks against synthetic loopback fixtures. These runs verify app behavior locally.
- The repeatable Chromium rehearsal passed seven workflow cases and the parent test. Node reported eight passes with zero failures or skips.
- Twelve focused local Chromium scripts also passed across account, donor, donation, search, requests, contact and notification, support, admin dashboard, alerts, moderation, cooldown settings, and PWA workflows.
- The Vite production build and `git diff --check` passed.

## Release acceptance checklist

| # | Requirement | Result | Evidence or limit |
| --- | --- | --- | --- |
| 1 | Register, sign in and sign out | PASS | All three exercised through the browser, including invalid and duplicate registration and invalid credentials. |
| 2 | Supported donor and requester roles | PASS | Dual-role account passed protected route checks. Pilot donor provisioning is still pending. |
| 3 | No self-assigned admin privileges | PASS | Registration rejects admin-role input. Direct non-admin paths are denied. |
| 4 | Donor profile creation and management | PASS | Browser create, edit, validation and retention checks, with public/private visibility. |
| 5 | Donation records saved correctly | PASS | Saved self-reported history in the browser, plus UTC and Pakistan midnight tests. |
| 6 | One eligibility service and approved cooldown | PASS | Shared calculation verified with the synthetic configured policy. Real pilot policy remains pending. |
| 7 | Search by blood group and city | PASS | Browser filters and public API pagination verified. |
| 8 | Only permitted and eligible donors appear | PASS | Test fixtures excluded recent, incomplete, hidden, and suspended profiles. |
| 9 | Public donor phone and medical data stay private | PASS | Public API allowlist, profile redaction and browser display checks. |
| 10 | Requester creates and tracks notices | PASS | Browser creation and owner history. Allowed edits are terminal status changes. |
| 11 | Donor accepts or declines contacts | PASS | Both outcomes exercised through the inbox. |
| 12 | Contact details require consent | PASS | Pending contact hides the phone, and disclosed phone appears only after explicit consent. |
| 13 | Unrelated users cannot access private contacts | PASS | The unrelated requester receives 404. |
| 14 | Users receive in-app notifications | PASS | Contact and synthetic emergency alert notifications verified, including ownership and phone-free payloads. |
| 15 | Expiry job automatically closes overdue notices | PASS locally | The command persists `expired` at or after the UTC deadline. Tests verify repeated and overlapping executions and protection of manual terminal and hidden states. Production cron is NOT VERIFIED. |
| 16 | Administrators manage users | PASS | Admin dashboard and users page, suspension and reactivation, protected request rejection and required fresh login. |
| 17 | Administrators moderate reported requests | PASS | Report review and hide action, with public detail unavailable after moderation. |
| 18 | Administrators manage configured cooldown | PASS | Existing controls and activation exercised with test-only policy. |
| 19 | Users submit support tickets | PASS | Browser submission and owner tracking. |
| 20 | Administrators respond to support tickets | PASS | Inbox and response checks, plus denial for the unrelated account. |
| 21 | AuditLog records sensitive actions | PASS | Authenticated actor and completed outcome checked for representative admin changes. Fault and retry cases are covered by the backend suite. |
| 22 | PWA manifest and worker | PASS | Production build under loopback served the manifest and icons, activated the worker, and exercised install help. See [PWA verification](pwa-testing.md) for installation and update evidence. |
| 23 | Private API data stays out of Cache Storage | PASS | Authenticated browser workflows left only the public build allowlist in Cache Storage and no browser web storage entries. |
| 24 | Responsive on mobile and desktop | PASS | Chromium at 360 × 800, 390 × 844, and 1440-wide viewports. Physical Android and iPhone behavior is NOT VERIFIED. |
| 25 | Critical tested security and privacy controls pass | PASS | Local auth, consent, ownership, branch permissions, suspension, and caching tests passed. See the [security review](phase-1-security-review.md) for limitations. |
| 26 | Production HTTPS before release | NOT VERIFIED | No approved live origin was available. Production proxy, certificate, database isolation and operational checks remain pending. |
| 27 | Qualified staff retain suitability responsibility | PASS | The donor self-check unavailable state and cooldown screen distinguish application status from medical suitability. No medical questionnaire, scoring, or advice was simulated. |

## Remaining release gates

| Gate | Status | Required action and authority | Blocks live release |
| --- | --- | --- | --- |
| Cron installation and monitoring | NOT VERIFIED | An authorized VPS operator must install the five-minute entry, verify it executes, and confirm persistence and logging on staging. See the [deployment checklist](deployment-readiness.md). | Yes |
| Production HTTPS and infrastructure | NOT VERIFIED | The authorized deployment operator needs the approved domain and VPS. Verify DNS, certificate, redirect, proxy headers, cookie flags, cache behavior, database boundary, and certificate renewal. See the [HTTPS checklist](deployment-readiness.md#https-checks-for-the-approved-live-origin). | Yes |
| Physical Android Chrome and iPhone Safari | NOT VERIFIED | A tester with both device types and the authorized HTTPS staging build must complete the [device checklist](pwa-testing.md#physical-device-checklist) and record models, versions, results and failures. | Yes |
| Reviewed self-check and cooldown policy | PENDING REVIEW | Qualified donation-centre and authorized policy/privacy reviewers must approve the rules and handling. Pilot leadership must explicitly approve proceeding with the self-check disabled if proposed. See [self-check review](self-check-review.md). | Yes, until the required policy and scope decision are approved |
| Live pilot operating policy | PENDING APPROVAL | Project owner and appointed pilot decision-makers must approve the real locations, participant scope, moderation, privacy, support, incident response and pause criteria. See [live pilot policy](live-pilot-policy.md). | Yes |
| Authorized onboarding | PENDING APPROVAL | The project owner must authorize named operators, a trusted initial administrator process, donor-role assignment and verification, and recovery and escalation procedures. See [account onboarding](live-pilot-policy.md#account-onboarding). | Yes |

## Usability and limitations

Focused Chromium checks exercised keyboard-operable controls, labeled fields, confirmation and cancel actions, narrow and desktop navigation and forms, responsive tables, and loading, empty, validation and retry states. These checks do not establish complete accessibility conformance, all-state contrast or tap-target measurements, or behavior on a physical device. First-party production deployment and physical-device installation require separate verification.

## Commands

From the repository root with Node 24, the existing dependencies and a local MongoDB listener:

```sh
NODE_ENV=test APP_ORIGIN=http://localhost:5173 MONGODB_URI=mongodb://127.0.0.1:27017/lifedrop_phase1_test npm --prefix server test
npm --prefix client run build
BAKHSH_BROWSER_DRIVER=/workspace/scratch/lifedrop-browser-check/node_modules/playwright-core/index.mjs \
BAKHSH_CHROMIUM=/usr/bin/chromium \
XDG_CACHE_HOME=/workspace/scratch/lifedrop-browser-cache \
XDG_CONFIG_HOME=/workspace/scratch/lifedrop-browser-config \
node --test client/tests/pilot-rehearsal.mjs
git diff --check
```

The browser runner uses the workspace's existing Chromium and browser driver. Equivalent local installations can be supplied by path. The test retains its existing environment variable names and disposable database prefix for compatibility with earlier commands. No project dependencies were added.
