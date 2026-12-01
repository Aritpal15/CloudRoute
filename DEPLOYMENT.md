# Deployment readiness

CloudRoute has a Next.js frontend and a FastAPI API. Projects currently live in each user's browser `localStorage`; the API database model and migration are groundwork and do not yet provide cross-device project storage. Deploying the app does not back up or synchronize browser projects.

## Frontend

Use a Node.js deployment that supports the Next.js server runtime. From `frontend/`:

```powershell
npm ci
npm run typecheck
npm run build
npm run start
```

Set `NEXT_PUBLIC_API_BASE_URL` at build time to the HTTPS origin serving the API, for example `https://api.example.com`. If unset, local development uses `http://127.0.0.1:8000`. `NEXT_PUBLIC_` values are embedded in the browser bundle at build time, so rebuild when the API origin changes. Do not put secrets in this variable.

## API

Use Python 3.11 or newer. From `backend/`, install the locked dependencies and run migrations before starting the API:

```powershell
uv sync --frozen --extra dev
$env:CLOUDROUTE_ENV = "production"
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST:5432/DATABASE"
$env:CORS_ORIGINS = "https://app.example.com"
uv run alembic upgrade head
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Supply database credentials through the deployment platform's secret manager. Production requires PostgreSQL and explicit HTTPS CORS origins. Terminate TLS at a trusted ingress or platform, restrict API ingress to the frontend where practical, and expose `GET /health` for health checks. Keep API docs disabled in production as configured.

## Before a public launch

- Configure a real HTTPS frontend origin and API origin, then rebuild the frontend.
- Confirm ingress, CORS, health checks, database backups, migration execution, and log retention in the selected hosting platform.
- Decide whether browser-only storage meets the product's data retention and recovery requirements. Current projects are not sent to the API or stored in PostgreSQL.
- Review the supported AWS price profiles and exclusions. EC2 and EBS estimates fail closed when the AWS source file exceeds the bounded reader.
- Run the frontend type check and production build, the backend test suite, and dependency audits against the lockfiles being deployed.

This repository does not define a cloud provider, container image, infrastructure stack, or production secrets. Those should be supplied by the deployment environment.
