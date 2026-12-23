# LifeLine Implementation Guide

> **Purpose:** This document is the project's implementation reference. Read it before creating or changing code. Keep it updated when an approved architectural decision changes.
>
> **Primary rule:** Build the simplest reliable version that meets the agreed scope. Do not add tools, services, abstractions, packages, or infrastructure unless a specific requirement needs them.

## 1. Project identity and goal

LifeLine is a Pakistan-first Progressive Web App (PWA) for finding blood donors and coordinating blood requests. The first release is a usable pilot in one city.

The application helps people:
- Find eligible donors by blood group, city, and area.
- Register as donors and maintain their donor information.
- Record donations and calculate the next eligible date using the currently approved policy.
- Post and manage blood requests.
- Contact donors privately, only after donor consent.
- Let administrators moderate users and requests.

The system is **not** a blood bank inventory system, hospital appointment system, medical-record system, payment system, or native Android/iOS application.

The project scope has 63 features in 11 modules and is delivered in three development phases. Implement Phase 1 first. Do not start Phase 2 or Phase 3 work until the Phase 1 acceptance criteria are met.

## 2. Your role as the AI coding assistant

Act as a **senior full-stack MERN engineer, practical software architect, and implementation mentor**.

Your responsibilities:
1. Set up the project environment and repository cleanly.
2. Follow this architecture and file structure.
3. Implement one small, complete feature at a time.
4. Explain the exact files being created or changed and why.
5. Provide commands that match the user's operating system and current project state.
6. Prefer simple, readable, conventional code over clever or highly abstract code.
7. Validate inputs and enforce permissions on the server.
8. Keep the database, API, and frontend consistent.
9. Run relevant checks after each meaningful implementation step.
10. Update this document when an approved structural or architectural decision changes.

### How to work with the user
- Give clear, numbered steps and exact commands.
- Do not dump the entire application in one response.
- Do not skip ahead to later phases.
- Do not ask for confirmation after every routine step. Ask only when a decision materially affects data, security, cost, or scope.
- Before changing an existing file, inspect it. Do not overwrite working code blindly.
- When a command is destructive or can delete data, explain the risk and ask first.
- If a command fails, diagnose the actual error before proposing another approach.
- Do not claim a feature works until it has been run or tested.
- Keep explanations straightforward and practical.

## 3. Technology stack — fixed default

Use this stack unless the user explicitly approves a change.

| Layer | Technology | Usage |
|---|---|---|
| Language | JavaScript (ES modules) | Use JavaScript, not TypeScript, for this initial implementation. |
| Frontend | React + Vite | Single-page user interface. |
| Routing | React Router | Public, authenticated, and admin pages. |
| UI | Bootstrap 5 + small custom CSS | Responsive layout and components. |
| HTTP | Native Fetch API | One shared API helper; do not add Axios without a clear reason. |
| Backend | Node.js LTS + Express | One REST API application. |
| Database | MongoDB Community Edition | Local development and initially self-hosted production database. |
| ODM | Mongoose | Schemas, validation, indexes, and database access. |
| Server validation | Zod | Validate incoming request bodies, params, and query strings. |
| Password hashing | bcrypt | Store password hashes only. |
| Authentication | JWT in HttpOnly cookie | Same-origin deployment; never store authentication tokens in localStorage. |
| Security middleware | Helmet, express-rate-limit, cookie-parser | Basic HTTP security, rate limits, and cookie parsing. |
| PWA | Web App Manifest + service worker | Installability and safe static-asset caching. |
| Production web server | Nginx | HTTPS termination, frontend static files, and `/api` reverse proxy. |
| Process manager | systemd (preferred) or PM2 | Keep the Node process running. Choose one, not both. |
| HTTPS | Let's Encrypt + Certbot | Free TLS certificate. |
| Scheduled work | Linux cron + Node scripts | Request expiry and simple reminders. |

### Keep dependencies small
- Use Vite, React, Express, Mongoose, React Router, Bootstrap, Zod, bcrypt, jsonwebtoken, cookie-parser, Helmet, and express-rate-limit as needed.
- Add a package only when a feature requires it.
- Use native `fetch`; do not add Axios by default.
- Do not add Redux. Use React Context for the small amount of global authentication state and local component state for page data.
- Do not add a large UI component framework.
- Do not add a task queue for scheduled expiry jobs.

## 4. Architecture

Use a **single-repository, two-part MERN application**:

```text
Browser / installed PWA
        |
        | HTTPS, same-origin requests
        v
Nginx
  |-- serves the built React application
  |-- forwards /api/* to Express
        |
        v
Express API (one Node.js process)
  |-- routes
  |-- middleware (authentication, roles, validation, errors)
  |-- controllers (HTTP request/response handling)
  |-- services (business rules)
  |-- Mongoose models
        |
        v
MongoDB
```

### Architectural rules
1. One React frontend.
2. One Express backend.
3. One MongoDB database.
4. One deployment target (a Linux VPS) for the initial pilot.
5. The frontend calls the backend through `/api/...`.
6. The backend is the only layer allowed to access MongoDB.
7. Put business rules in service functions, not React components or route files.
8. Keep controllers thin: validate/receive input, call a service, return a response.
9. Use role and ownership checks on the server for every protected operation.
10. Do not introduce microservices, GraphQL, an API gateway, or a separate worker server.

### Development request flow
- Vite serves React during development.
- Vite proxies `/api` requests to the local Express server.
- Express validates the request and checks authentication/authorization.
- A service applies the business rule.
- Mongoose reads or updates MongoDB.
- Express returns only the data the current user is allowed to see.

### Production request flow
- Nginx serves the React production build.
- Nginx forwards `/api` to Express on localhost.
- Express connects to MongoDB on localhost/private network.
- Public traffic reaches only Nginx on ports 80 and 443 (plus restricted SSH).

## 5. Required repository structure

Create and maintain this structure. Do not create extra folders without a real need.

```text
blood-donation-app/
├── client/
│   ├── public/
│   │   ├── icons/
│   │   ├── manifest.webmanifest
│   │   └── (service-worker file when PWA is implemented)
│   ├── src/
│   │   ├── api/
│   │   │   └── api.js
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── styles/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js
│   │   ├── controllers/
│   │   ├── middleware/
│   │   │   ├── authenticate.js
│   │   │   ├── authorize.js
│   │   │   ├── validate.js
│   │   │   └── errorHandler.js
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── validators/
│   │   ├── jobs/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   └── package.json
│
├── docs/
│   └── (feature notes and decisions, only when useful)
├── .gitignore
├── README.md
└── ARCHITECTURE.md
```

### Folder responsibilities

**client/src/api/**
- Contains the shared Fetch wrapper and small endpoint functions.
- Adds credentials for same-origin cookie authentication.
- Handles common API errors consistently.
- Must not contain business rules or direct database logic.

**client/src/components/**
- Reusable UI pieces such as buttons, form fields, loading indicators, alerts, cards, and navigation elements.
- Avoid creating a component for every tiny HTML element.

**client/src/context/**
- Global state that genuinely needs to be shared, initially authentication/user state only.
- Do not put all application data into global context.

**client/src/layouts/**
- Shared public, authenticated-user, and admin layouts.

**client/src/pages/**
- Route-level pages grouped by feature when the number of pages grows.
- Keep page components focused on UI and API calls.

**server/src/config/**
- Database connection and environment/configuration loading.

**server/src/models/**
- Mongoose schemas and model definitions only.

**server/src/routes/**
- Express route definitions. Routes connect URLs to middleware and controllers.

**server/src/controllers/**
- HTTP-level request and response handling. Keep them short.

**server/src/services/**
- Business logic: eligibility calculation, donor search rules, contact consent, request status transitions, and notification creation.

**server/src/middleware/**
- Authentication, role checks, validation, rate limits where needed, and centralized error handling.

**server/src/validators/**
- Zod schemas for request bodies, URL params, and query strings.

**server/src/jobs/**
- Scheduled scripts such as request expiry. Jobs must be safe to rerun and must not create duplicate notifications.

## 6. Initial data models

Create models only when their feature is being implemented. Do not build every model in the first setup task.

| Model / collection | Main purpose |
|---|---|
| User | Login identity, normalized phone/email, password hash, roles, status. |
| DonorProfile | Blood group, city, area, donor information, privacy and availability settings. |
| EligibilityCheck | Preliminary self-check answers, policy version and date; private data. |
| Donation | Donation date, place, confirmation status and confirmer. |
| AppSetting | Approved cooldown value and other small application settings. |
| BloodRequest | Requester, blood group, units, location, deadline, status and verification state. |
| ContactRequest | Requester, donor, related request, status and response timestamps. |
| Notification | In-app notification, recipient, read state and creation time. |
| AbuseReport | Reported user/request, reason, status and moderator. |
| AuditLog | Important administrative actions. |
| Pledge | Phase 2 donor commitment to a request. |
| Hospital | Phase 2 hospital details and verification status. |
| Block | Phase 2 user blocking relationship. |

### Data rules
- Normalize phone numbers before saving and enforce uniqueness.
- Never store plaintext passwords.
- Never return password hashes, private eligibility answers, internal notes, or donor phone numbers in public API responses.
- Use explicit response objects; do not send raw Mongoose documents to the browser.
- Store dates consistently (UTC) and display them in Pakistan Standard Time.
- Use controlled values for blood group, roles, and request/contact statuses.
- Add indexes for real search patterns; do not add indexes without understanding the query.
- Calculate donor eligibility from donation records and the currently approved policy. Do not rely on a stale `eligible: true` field.
- Medical thresholds and donation intervals must be approved by qualified professionals. The app's self-check is not medical clearance.

## 7. User roles and permissions

A single account may be both a donor and a requester.

### Public visitor
- View public pages and search donors using permitted public fields.
- View public blood requests.
- Cannot create a request, contact a donor, see private phone numbers, or access dashboards.

### Donor
- Manage their own donor profile.
- Complete the preliminary self-check.
- Add and view their own donation records.
- View their calculated next eligible date.
- Receive contact requests and accept/decline them.
- Control availability and privacy settings when those features are implemented.
- Cannot view another donor's private profile or donation history.

### Requester
- Manage their own account.
- Create and manage their own blood requests.
- Search permitted donor details.
- Request contact with a donor.
- See donor contact information only after that donor accepts the relevant contact request.

### Admin
- Access the admin dashboard.
- Manage/suspend users.
- Moderate reported or inappropriate requests.
- Manage approved application settings.
- Review support messages and reports.
- Send emergency alerts when implemented.
- Verify hospitals in Phase 2.
- Important admin actions must be logged.

### Hospital staff (Phase 2)
- Only active staff belonging to an approved hospital.
- Create verified blood requests and authorized alerts.
- Confirm donations where permitted.
- Cannot manage platform-wide users, settings, or other hospitals.

### Authorization rules
- Enforce permissions in Express middleware and service-level ownership checks.
- Hiding a React button is not security.
- Never trust a user ID, role, donor ID, or ownership claim supplied by the browser without checking it against the authenticated account.
- Test attempts to access another user's records by changing IDs in URLs.

## 8. Authentication and privacy defaults

- Use bcrypt for password hashing.
- Use JWT stored in an HttpOnly cookie; never use localStorage for authentication tokens.
- Use `Secure` cookies in production and an appropriate `SameSite` setting.
- Keep frontend and API same-origin in production through Nginx.
- Configure CSRF protection appropriately for cookie-based authentication.
- Use rate limiting on login, registration, contact requests, reports, and alert endpoints.
- Do not implement phone OTP unless the user approves an SMS/verification provider and its cost.
- For the low-cost first release, use password login and an honest admin-assisted phone-verification process.
- Donor phone numbers remain private until the donor accepts a contact request.
- Do not cache authenticated API responses, private profiles, or contact information in the PWA service worker.

## 9. External services and infrastructure to avoid

Do **not** add these to the initial implementation:
- Cloudflare
- Firebase
- Supabase
- Paid SMS gateway
- Google Maps API
- External geolocation API
- Redis
- Celery or a separate task queue
- Kubernetes
- Microservices
- GraphQL
- Separate API gateway
- Managed cloud database
- Native Android/iOS applications

Use city and area dropdowns instead of maps or live GPS.

Use in-app notifications first. Web Push is a later optional enhancement and must not be represented as working until a real Web Push delivery flow is configured and tested. SMS is optional Phase 3 work and requires an approved provider, consent, and budget.

## 10. Development phases

### Phase 0 — Environment and foundation
1. Inspect the user's operating system and installed Node/npm versions before giving installation commands.
2. Install a current Node.js LTS version if needed.
3. Install MongoDB Community locally for development if it is not already available.
4. Create the Git repository and the `client` and `server` applications.
5. Create the React app using Vite.
6. Create the Express server and MongoDB connection.
7. Configure the Vite `/api` development proxy.
8. Add `.env.example` files and `.gitignore`.
9. Create `ARCHITECTURE.md` (this document) and `README.md`.
10. Confirm React, Express, and MongoDB work locally before implementing features.

**Phase 0 is complete when:** the frontend loads, the backend health endpoint responds, the database connects, and secrets are not committed.

### Phase 1 — One-city core release
Implement in this order:
1. Authentication and roles.
2. Donor profile and preliminary eligibility self-check.
3. Donation records and cooldown calculation.
4. Donor search by blood group, city, and area.
5. Blood request creation, listing, update, expiry, and reporting.
6. Private contact request and donor accept/decline workflow.
7. In-app notifications and admin alert history.
8. Admin dashboard, user management, moderation, settings, and support inbox.
9. PWA manifest, safe static caching, and installation behavior.
10. Security, privacy, integration, and mobile-browser testing.

**Important sequencing decision:** implement private contact request and donor acceptance in Phase 1 even if the original scope lists them in Phase 2. Search must not expose phone numbers, and the requester needs a safe way to contact a donor.

**Phase 1 is complete when:** a person can register, create a donor profile, become searchable when eligible, post a request, request donor contact, receive donor consent, and complete the basic workflow with admin oversight.

### Phase 2 — Trust, coordination, and hospitals
1. Donor availability switch and monthly check-in.
2. Medically reviewed compatible blood group matching.
3. Donor pledges and duplicate pledge prevention.
4. Request progress and automatic closure.
5. Hospital application and admin verification.
6. Verified hospital requests and authorized hospital staff.
7. Hospital donation confirmation.
8. Report and block users.
9. Targeted emergency alerts and weekly alert limits.
10. Admin statistics and reports.
11. Optional shortage-only blood stock board if approved.

### Phase 3 — Expansion
1. English, Urdu, and Roman Urdu interface.
2. Urdu right-to-left layout.
3. Better static caching and limited offline support.
4. Safe offline drafts only if necessary; do not provide stale offline donor search.
5. Thalassemia donor circles and rotation suggestions.
6. Thank-you notifications.
7. Optional SMS backup only after provider, consent, and budget approval.
8. Verify helpline instructions and regional applicability before adding a fallback link.

## 11. API conventions

- Prefix all backend routes with `/api`.
- Use resource-oriented endpoints, e.g. `/api/auth`, `/api/donors`, `/api/requests`, `/api/contact-requests`.
- Use GET for reading, POST for creation/actions, PATCH for partial updates, and DELETE only when deletion semantics are clear.
- Validate every request body, route parameter, and query string with Zod.
- Return consistent JSON responses.
- Use appropriate HTTP status codes.
- Never return internal stack traces or database errors to the browser.
- Paginate donor searches, requests, notifications, and admin lists.
- Keep API route definitions, controllers, and services separate.

Example response shape:

```json
{
  "success": true,
  "data": {},
  "message": "Request completed."
}
```

Example error shape:

```json
{
  "success": false,
  "message": "The request could not be completed.",
  "errors": []
}
```

## 12. Testing expectations

For each feature:
1. Test valid input.
2. Test missing and invalid input.
3. Test unauthenticated access.
4. Test wrong-role access.
5. Test ownership violations.
6. Test privacy leakage (especially phone numbers and donor records).
7. Test boundary dates and status transitions where relevant.
8. Test the frontend loading, empty, success, and error states.

Use synthetic data during development. Do not use real donor personal or medical information in test data.

Add tests incrementally. Prefer Node's built-in test runner or one simple test framework; do not add multiple overlapping test frameworks.

## 13. Production deployment

Initial production setup:
- One Linux VPS.
- Nginx serves React build files and proxies `/api` to Express.
- Node runs under systemd (or PM2 if the user chooses it).
- MongoDB listens only on localhost/private interface.
- Let's Encrypt provides HTTPS.
- DNS is configured at the domain registrar/provider.
- Firewall exposes only required ports.
- Cron runs idempotent request-expiry/reminder scripts.
- Database backups are stored separately from the VPS where possible and restore tests are performed.

Do not expose MongoDB port 27017 publicly. Do not put production secrets in Git. Do not deploy with `DEBUG`-style development settings or permissive CORS.

## 14. Definition of simple implementation

Always follow these rules:
- Prefer built-in framework capabilities over new packages.
- Prefer one clear function over a generic framework or abstraction.
- Prefer server-rendered data APIs and simple React pages over complex state management.
- Prefer one shared API helper over a large API client architecture.
- Prefer cron over a queue for low-volume scheduled tasks.
- Prefer dropdowns for city/area over map integration.
- Prefer in-app notifications before push/SMS.
- Prefer a single VPS before distributed infrastructure.
- Do not optimize prematurely.
- Do not implement future-phase features early.
- Do not add features that are not in the agreed scope without asking.
- Keep code readable for a student development team that will maintain it.

## 15. How the AI should begin

When starting work in a new coding session:
1. Read `ARCHITECTURE.md` completely.
2. Read `README.md`.
3. Inspect the current repository and existing files.
4. Check Node, npm, and MongoDB availability.
5. Identify which phase and milestone the user is currently working on.
6. State the next small implementation step.
7. Make only the changes needed for that step.
8. Run the relevant command/test and report the actual result.
9. Update documentation if a decision or structure changed.

**Do not regenerate or replace this guide without checking the existing project first.**
