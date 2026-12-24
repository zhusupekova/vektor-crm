# Vektor · When two people delete one task

An author and an administrator can both delete a task. If they click at the same time, only one request should succeed. An audit entry for a change that did not happen is as misleading as a missing entry.

## Where the decision lives

[Express](../server.ts) authenticates the request and validates the input. The [write module](../src/db/taskWrites.ts) handles the database decision. It reads the actor under a shared lock, then locks the task for update. Neither the role nor the assignment can change under this decision. Other tasks remain available to unrelated writers.

| Actor | Update | Delete |
| --- | --- | --- |
| Administrator or author | Yes | Yes |
| Assignee only | Yes | No |
| Other member | No | No |

The write and its activity row commit together. A second delete waits for the first transaction and then sees no row. It receives HTTP 404. If the audit write fails, PostgreSQL rolls the change back.

## Reproduce it

[The API suite](../tests/tasks.test.mjs) creates and removes a random schema in a disposable local PostgreSQL database. Use a local account allowed to create schemas. It substitutes Firebase token verification, then runs real HTTP requests through Express, the authorization middleware and Drizzle. No cloud login is needed.

```sh
npm ci
TEST_DATABASE_URL=postgresql://localhost/postgres node --test tests/tasks.test.mjs
```

The rollback test installs a constraint in the isolated schema to reject an audit update. It then checks the previous status directly in SQL. The concurrency test checks the pair of responses and the exact sequence of audit rows.

## Boundary

The public preview stores task changes in session storage. The local Compose demo uses PostgreSQL. The tests cover one workspace and task writes. They do not establish tenant isolation, real identity-provider availability or database performance under load.
