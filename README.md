# Daylist

A layout scaffold for the GetFly personal task manager assignment. It includes a responsive task dashboard and account screens built with React, TypeScript, Vite, and Tailwind CSS. The Express API includes a MongoDB connectivity check.

## Run the frontend

Install Node.js 22.12+ or a newer supported release and npm, then run:

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. The task preview supports creating, editing, deleting, completing, reopening, searching, and filtering sample tasks. Changes reset on refresh. The sign-in, registration, and profile screens are previews.

## Run the API with local MongoDB

Install MongoDB Community Server and run from the project root:

```sh
mkdir -p .mongo-data
mongod --dbpath .mongo-data --bind_ip 127.0.0.1
```

In another terminal, run:

```sh
cp .env.example .env
npm run dev:api
```

Open `http://127.0.0.1:3001/api/health` to check the database connection. `API_PORT` is the local API port, `MONGODB_URI` is the connection string, and `MONGODB_DATABASE` is the database name. The example file includes local defaults. Keep `.env` and `.mongo-data/` out of Git.

## Project structure

- `client/` contains the task dashboard, account screens, and Tailwind setup.
- `server/` contains the Express entry point and MongoDB health endpoint.

Authentication and MongoDB task persistence are pending. When those routes are added, task operations must derive the owner from the authenticated session and restrict each query to that owner.

Run `npm run build` to type-check the project and build the frontend.
