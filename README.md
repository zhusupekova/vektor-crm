# Vektor

[![Verify](https://github.com/zhusupekova/vektor-crm/actions/workflows/verify.yml/badge.svg)](https://github.com/zhusupekova/vektor-crm/actions/workflows/verify.yml)

[Engineering notes · Task permissions and rollback](docs/engineering.md) · [Tests](tests/tasks.test.mjs)

Team CRM with task permissions, project tracking and an audit log. React, Express and PostgreSQL.

[Live demo](https://zhusupekova.github.io/Vektor/) · [Portfolio](https://zhusupekova.github.io/) · [Browser test](tests/preview.test.mjs)

![Vektor desktop preview](docs/preview.jpg)

## Walkthrough

A project manager can follow a client from the account list to a project and its assigned tasks. Try the client and project tabs in the read-only demo.

## Code guide

- [Read-only responses for the static demo](src/lib/demo.ts)
- [20 authenticated Express routes and task-level permissions](server.ts)
- [PostgreSQL queries, workspace seeds and role updates](src/db/queries.ts)
- [Zod schemas for API inputs](src/shared/validation.ts)

## Run locally

Use Node.js 22.13 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by the development server.

The default development and build commands use fixture data. For the full server, copy `.env.example` to `.env` and configure a disposable PostgreSQL database and a Firebase project with Google sign-in. Set the owner UID before the first login. Configure Firebase Admin using Application Default Credentials. Keep service credentials outside the web root.

Apply the schema to an empty local database with `npx drizzle-kit push --config=src/db/drizzle.config.ts`, then run `npm run dev:server`. Use separate database accounts for schema management and application access.

## Verification

The browser test starts a local preview of the production build and checks a user interaction in Chrome. Install Google Chrome before running it.

```sh
npm run lint
npm run build
npm test
```

The same steps run in [GitHub Actions](.github/workflows/verify.yml).
