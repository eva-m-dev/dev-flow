# DevFlow

DevFlow is a project management application for development teams. Organize
projects and tasks, collaborate with members, move work across a Kanban board,
and monitor progress from a dashboard. Accounts, projects, tasks, and activity
are persisted in PostgreSQL.

## Features

- Project and task management with search, filters, deadlines, and priorities.
- A drag-and-drop Kanban board with optimistic updates and rollback on failure.
- Project invitations, role-based permissions, member profiles, and task comments.
- Dashboard metrics, project progress, upcoming deadlines, and recent activity.
- In-app notifications, profile and password settings, and light/dark themes.
- Registration, login, password recovery, and protected routes.

## Getting started

### Prerequisites

- Docker and Docker Compose.
- Ports `3000`, `4000`, `5432`, `1025`, and `8025` available locally.
- Node.js 24.15+ (24.x) and npm 10+ for running the applications or tests outside Docker.

### Run with Docker

From the project root:

1. Copy the environment template:

   ```sh
   cp .env.example .env
   ```

2. Generate a local authentication secret:

   ```sh
   openssl rand -hex 32
   ```

   Set `JWT_SECRET` in `.env` to the generated value. The other defaults are
   suitable for local development.

3. Build and start the application:

   ```sh
   docker compose --profile app up -d --build --wait
   ```

   Compose starts PostgreSQL, Mailpit, the API, and the frontend. The migration
   service applies database migrations before the API starts.

4. Open <http://localhost:3000> and register an account. Invitation and
   password-reset emails are available at <http://localhost:8025>.

The API is available at <http://localhost:4000/api>; its readiness endpoint is
<http://localhost:4000/api/health/ready>.

To stop the services without deleting data:

```sh
docker compose --profile app stop
```

PostgreSQL data is stored in the `postgres_data` Docker volume and survives
container restarts and removal. Removing the volume deletes the database.
The Docker setup does not seed an account automatically.

### Run locally with hot reload

This option runs PostgreSQL and Mailpit in Docker and the applications on the host.
From the project root:

```sh
nvm install && nvm use  # optional, if using nvm
npm ci
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Generate a secret with `openssl rand -hex 32` and set `JWT_SECRET` in
`backend/.env`. If you change the database credentials or port in the root
`.env`, update `DATABASE_URL` in `backend/.env` to match.

```sh
docker compose up -d --wait postgres mailpit
npm run db:generate
npm run db:deploy
npm run dev
```

The frontend runs on port `3000` and the API on port `4000`. To create optional
development sample data, run `npm run db:seed` after applying migrations.
Sign in using the `SEED_EMAIL` and `SEED_PASSWORD` from `backend/.env`. The
seed preserves existing records and does not reset an existing password.

## Testing

With dependencies installed and the Prisma client generated:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

`npm test` runs the frontend and backend unit/API tests without a database.
PostgreSQL integration tests use a separate database:

```sh
docker compose up -d --wait postgres
docker compose exec -T postgres psql -U devflow -d postgres -c 'CREATE DATABASE devflow_test'
npm run test:integration -w backend
```

Skip `CREATE DATABASE` if it already exists, and replace `devflow` with your
configured PostgreSQL user if different. Set `TEST_DATABASE_URL` in
`backend/.env` to the dedicated test database; its name must end in `_test`.
The tests apply migrations and clean up their own fixtures. Never point them at
the application database.

The GitHub Actions workflow runs lint, type checks, tests, PostgreSQL
integration tests, builds, and a dependency audit.

## Architecture

```mermaid
flowchart LR
    Browser --> Frontend["Next.js frontend"]
    Frontend --> State["Redux Toolkit / RTK Query"]
    State --> Proxy["Same-origin /api rewrite"]
    Frontend --> Session["Server-side session verification"]
    Proxy --> API["Express API"]
    Session --> API
    API --> Layers["Routes → Controllers → Services"]
    Layers --> Prisma["Prisma ORM"]
    Prisma --> DB[("PostgreSQL")]
    API --> SMTP["SMTP / Mailpit"]
```

The frontend and backend are separate npm workspaces. Next.js proxies browser
API requests to Express, keeping authentication cookies on the frontend host.
The backend validates input and enforces project membership and roles.

RTK Query manages server data and caching; Redux slices hold authentication,
profile, and UI state. Kanban status changes update the cache optimistically
and roll back if the API rejects the change.

```text
frontend/src/    Next.js routes, components, features, services, and store
backend/src/     Express routes, controllers, services, middleware, and validators
backend/prisma/  Prisma schema, migrations, and development seed
backend/tests/   API and database integration tests
docs/screenshots/
docker-compose.yml
```

## Technology

| Area | Stack |
| --- | --- |
| Frontend | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide |
| State and forms | Redux Toolkit, RTK Query, React Hook Form, Zod |
| Board and charts | dnd-kit, Recharts |
| Backend | Node.js, Express, TypeScript, Zod, JWT, bcrypt |
| Data and email | PostgreSQL, Prisma, Nodemailer, Mailpit |
| Testing and infrastructure | Vitest, React Testing Library, Supertest, Docker Compose, GitHub Actions |

## Configuration

Copy the relevant `.env.example` files before running locally. Never commit
secrets or reuse the example database credentials outside local development.

| File | Variables | Purpose |
| --- | --- | --- |
| `.env` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Compose PostgreSQL connection |
| `.env` | `JWT_SECRET` | Authentication secret for the Docker app profile |
| `backend/.env` | `DATABASE_URL`, `PORT`, `NODE_ENV` | API and database |
| `backend/.env` | `JWT_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` | Authentication, origins, cookies, and proxy trust |
| `backend/.env` | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASSWORD` | Invitation and password-reset email |
| `backend/.env` | `TEST_DATABASE_URL`, `SEED_EMAIL`, `SEED_PASSWORD` | Integration tests and optional development seed |
| `frontend/.env.local` | `API_INTERNAL_URL`, `NEXT_PUBLIC_API_URL` | API rewrite and server-side connection |

`JWT_SECRET` must contain at least 32 characters. `FRONTEND_URL` must be included
in the comma-separated `CORS_ORIGINS` allowlist. Set `TRUST_PROXY_HOPS` to the
actual number of trusted proxies. For production, use HTTPS, secure cookies,
TLS-enabled SMTP and PostgreSQL, and appropriate backups and monitoring.
Never put private secrets in `NEXT_PUBLIC_*` variables.

## Database

The Prisma schema defines users, projects, project memberships, tasks,
comments, notifications, invitations, activity logs, sessions, refresh tokens,
password-reset tokens, and rate-limit buckets. Foreign keys, unique
constraints, indexes, and cascading deletes maintain relationships.

```sh
npm run db:generate                    # Generate the Prisma client
npm run db:deploy                      # Apply existing migrations
npm run db:migrate -- --name add_feature  # Create a development migration
npm run db:studio                      # Open Prisma Studio
```

Project progress is calculated from persisted tasks. The completion chart
counts tasks currently marked Done by their UTC completion date; reopening a
task removes it from the chart.

## API

The frontend proxies `/api/*` to the Express API. Successful responses normally
use `{ "data": ... }`; errors use:

```json
{ "error": { "code": "ERROR_CODE", "message": "Description" } }
```

Project and task lists return `{ "data": [...], "meta": { "page", "pageSize",
"total", "totalPages" } }`. Other paginated endpoints return their items and
pagination metadata inside `data`.

For direct API calls, obtain `GET /api/auth/csrf` and retain its cookie.
Mutations require an allowlisted `Origin` and the returned token in the
`X-CSRF-Token` header, including registration and login. Retain the HttpOnly
session cookies returned by authentication.

### Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health`, `/api/health/ready` | Liveness and database readiness |
| GET | `/api/auth/csrf`, `/api/auth/me` | CSRF token and current user |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh` | Account and session operations |
| POST | `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/change-password` | Password recovery and changes |
| GET, POST | `/api/projects` | List or create projects |
| GET | `/api/projects/options` | Accessible project options |
| GET, PATCH, DELETE | `/api/projects/:projectId` | Project detail, update, or deletion |
| GET, POST | `/api/tasks` | List or create tasks |
| GET | `/api/tasks/board` | Complete filtered Kanban task set |
| GET, PATCH, DELETE | `/api/tasks/:taskId` | Task detail, update, or deletion |
| GET, POST | `/api/projects/:projectId/tasks` | List or create tasks within a project |
| GET, PATCH, DELETE | `/api/projects/:projectId/tasks/:taskId` | Task operations scoped to a project |
| POST | `/api/projects/:projectId/invitations` | Invite a project member |
| POST | `/api/invitations/accept` | Accept an invitation |
| GET, PATCH, DELETE | `/api/projects/:projectId/members/:memberId` | Member profile, role change, or removal |
| GET, POST | `/api/tasks/:taskId/comments` | List or add task comments |
| GET | `/api/projects/:projectId/activity` | Project activity |
| GET | `/api/notifications` | Personal notifications and unread count |
| PATCH | `/api/notifications/:notificationId/read` | Mark a notification read |
| GET | `/api/dashboard/overview`, `/api/dashboard/analytics` | Dashboard metrics and completion chart |
| PATCH | `/api/users/me`, `/api/users/me/theme` | Update profile or theme |
| GET, PATCH | `/api/users/me/preferences` | Read or update notification preferences |

### Example request bodies

Register: `POST /api/auth/register`

```json
{ "name": "Alex Morgan", "email": "alex@example.com", "password": "<at-least-12-characters>" }
```

Create a project: `POST /api/projects`

```json
{ "name": "API release", "description": "Prepare the next release", "status": "ACTIVE", "deadline": "2027-01-31T17:00:00Z" }
```

Create a task: `POST /api/tasks`

```json
{ "projectId": "<project-id>", "title": "Write integration tests", "description": "Cover the API", "status": "TODO", "priority": "HIGH", "assigneeId": "<member-user-id>", "deadline": "2027-01-25T17:00:00Z" }
```

Invite a member: `POST /api/projects/:projectId/invitations`

```json
{ "email": "teammate@example.com", "role": "MEMBER" }
```

Add a comment: `POST /api/tasks/:taskId/comments`

```json
{ "content": "Ready for review." }
```

Update assignment notifications: `PATCH /api/users/me/preferences`

```json
{ "taskAssignmentNotifications": false }
```

Project statuses are `PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, and
`ARCHIVED`. Task statuses are `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`,
and `DONE`; priorities are `LOW`, `MEDIUM`, `HIGH`, and `URGENT`.
Dates are ISO timestamps with a time zone. Send `null` to clear a deadline or
assignment. Nested task creation takes the project ID from the URL.

Project and task lists accept `page`, `pageSize`, `q`, `status`, `sortBy`, and
`sortOrder`. Tasks also support `projectId`, `priority`, `assigneeId` (a user ID
or `unassigned`), and `overdue=true`. The default page size is 12; the maximum
is 100. The board accepts the same task filters without pagination.
`GET /api/notifications?unreadOnly=true` filters before pagination while
retaining the overall unread count.

## Permissions and security

| Action | Owner | Admin | Member |
| --- | --- | --- | --- |
| View project, tasks, and member profiles | Yes | Yes | Yes |
| Create, edit, or delete project tasks | Yes | Yes | Yes |
| Edit or archive project | Yes | Yes | No |
| Delete project | Yes | No | No |
| Invite or remove regular members | Yes | Yes | No |
| Invite admins or manage non-owner roles | Yes | No | No |

Non-members cannot access project resources. Owners cannot be removed or
demoted, and ownership transfer is not supported. An assignee must belong to
the task's project. Removing a member clears their project assignments and
notifications. Invitations expire after seven days and must be accepted by an
account with the invited email address.

Passwords are hashed with bcrypt. Authentication uses short-lived access JWTs,
rotating refresh tokens, HttpOnly cookies, CSRF protection, and server-side
session checks. Password changes revoke all sessions. The API validates input,
limits request rates, and returns 404 for inaccessible project resources.
Disabling assignment notifications affects future in-app assignments only;
existing notifications, invitations, and essential email are unaffected.

## Screenshots

Captured from the running application with temporary sample data.

![Dashboard with project analytics](docs/screenshots/dashboard.png)
![Kanban board](docs/screenshots/board.png)
![Account notification settings](docs/screenshots/settings.png)
![Sign-in page](docs/screenshots/login.png)
