# Vektor

[![Verify](https://github.com/zhusupekova/vektor-crm/actions/workflows/verify.yml/badge.svg)](https://github.com/zhusupekova/vektor-crm/actions/workflows/verify.yml)

[Engineering notes · Task permissions and rollback](docs/engineering.md) · [Tests](tests/tasks.test.mjs)

Team CRM with task permissions, project tracking and an audit log. React, Express and PostgreSQL.

[Live demo](https://zhusupekova.github.io/Vektor/) · [Portfolio](https://zhusupekova.github.io/) · [Browser test](tests/preview.test.mjs)

![Vektor desktop preview](docs/preview.jpg)

## Walkthrough

1. Open **Задачи** (Tasks) in the public demo and change a task status.
2. Return to **Обзор** (Overview) to compare the completion count. **Сбросить демо** resets the sample workspace.
3. For the database path, [run the local stack](#run-the-full-demo). Compare the [transaction](src/db/taskWrites.ts) with the [rollback test](tests/tasks.test.mjs).

The PostgreSQL suite skips when `TEST_DATABASE_URL` is unset. CI runs it against a disposable database.

## Code guide

- [Session-scoped responses for the static demo](src/lib/demo.ts)
- [20 authenticated Express routes and task-level permissions](server.ts)
- [PostgreSQL queries, workspace seeds and role updates](src/db/queries.ts)
- [Zod schemas for API inputs](src/shared/validation.ts)

## Run the full demo

```sh
docker compose up --build
```

Open [localhost on port 4311](http://127.0.0.1:4311/). Use sample data only. Stop with `docker compose down`.

Pick a sandbox role to try the Express API against PostgreSQL. The role selector is restricted to the local demo configuration. The [public task preview](https://zhusupekova.github.io/Vektor/) stores changes in one tab. [Swagger UI](https://zhusupekova.github.io/Vektor/api-docs/) documents 20 authenticated operations. Use the local API link after selecting a role to send requests.

![Workflow](docs/diagrams/workflow.png)

[Editable diagram](docs/diagrams/workflow.drawio) · [Build and coverage reports](https://github.com/zhusupekova/vektor-crm/actions/workflows/verify.yml)

CI checks the production build, runs tests and starts the Docker stack. The Node coverage report covers modules loaded by Node tests. Chrome behavior is checked separately. A successful main build produces a Pages release artifact.

## Run locally

Use Node.js 24.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by the development server.

The default development and build commands use fixture data. For the full server, copy `.env.example` to `.env` and configure a disposable PostgreSQL database and a Firebase project with Google sign-in. Set the owner UID before the first login. Configure Firebase Admin using Application Default Credentials. Keep service credentials outside the web root.

Apply the schema to an empty local database with `psql -v ON_ERROR_STOP=1 -d YOUR_DATABASE -f docs/init.sql`, then run `npm run dev:server`. Use separate database accounts for schema management and application access.

## Verification

The browser test starts a local preview of the production build and checks a user interaction in Chrome. Install Google Chrome before running it.

```sh
npm run lint
npm run build
npm test
```

The same steps run in [GitHub Actions](.github/workflows/verify.yml).
