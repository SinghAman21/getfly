# Daylist

Daylist is a personal task manager built for the GetFly React internship assignment in [goal.pdf](goal.pdf). Create an account, organize tasks by priority and deadline, and track what is pending, upcoming, overdue, or completed. Each account has its own task list.

## Run locally

You need Bun, Node.js 22.18 or newer, and either Docker Compose or an installed MongoDB Community Server.

```sh
bun install --frozen-lockfile
cp .env.example .env
docker compose up -d
```

Compose binds MongoDB to localhost and keeps its files in the project's ignored `.mongo-data/` directory. If MongoDB is installed directly, run the following in place of Docker Compose:

```sh
mkdir -p .mongo-data
mongod --dbpath .mongo-data --bind_ip 127.0.0.1
```

Start the API and frontend in separate terminals from the project root.

```sh
bun run dev:api
```

```sh
bun run dev
```

Open **http://localhost:5173** and create an account. The frontend proxies API requests to Express during development. Check the database connection at **http://127.0.0.1:3001/api/health**.

For a build served by Express, run `bun run build` followed by `bun run start` and open **http://127.0.0.1:3001**.

## Configuration

| Variable | Local default | Purpose |
|---|---|---|
| `API_PORT` | `3001` | Express port and Vite's API proxy target |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017` | MongoDB connection string |
| `MONGODB_DATABASE` | `getfly_tasks` | Application database |
| `COOKIE_SECURE` | `false` | Set to `true` when serving the app over HTTPS |

Keep real credentials in your local environment. The setup above uses an unauthenticated MongoDB instance bound to localhost for development.

## How it works

- `client/` contains the responsive React and Tailwind interface for tasks, account access, and profile settings.
- `server/` runs the TypeScript Express API on Node.js. MongoDB stores users, sessions, and tasks.
- Passwords use salted scrypt hashes. The browser receives an HTTP-only, SameSite session cookie, and the server stores a hash of its random token. Signing out revokes the current session. Changing the password revokes other sessions.
- The API assigns each task an owner from the authenticated session, then includes that owner in every list, read, update, and delete query. Attempting to access another account's task returns the same response as an unknown task.

## Verification

Run `bun run build` to type-check and compile the app. With MongoDB running, run `bun run test:integration` to verify account registration, profile and password changes, session revocation, the task lifecycle, and isolation between two accounts. The integration test uses a temporary MongoDB database and removes it after the run.

## Dashboard

![Daylist dashboard showing task views, search and priority filters, with four sample tasks](docs/dashboard.png)
