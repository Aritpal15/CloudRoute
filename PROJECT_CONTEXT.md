# CloudRoute Project Context

## Product objective

Build CloudRoute as a local-first cloud migration planning studio for developers, learners, startups, and small businesses. It must help users assess current infrastructure, understand migration readiness and risks, design an AWS target architecture, estimate published AWS costs, and prepare a practical migration roadmap. Local use must not require an AWS account.

## Product areas

The main navigation is limited to these six areas:

1. **Overview**: project summary, progress, insights, and access to saved projects.
2. **Assessment**: guided infrastructure assessment and supplementary configuration imports.
3. **Architecture**: interactive existing and target architecture designer.
4. **Cost Analysis**: sourced AWS pricing, comparisons, and optimization scenarios.
5. **Migration Plan**: phases, tasks, dependencies, effort estimates, risks, and readiness.
6. **Reports**: downloadable reports with architecture and cost details.

Settings are separate from the main navigation. Do not add other main sections without approval. Projects are saved locally at first and must support create, reopen, update, and management.

## Functional requirements

- The guided assessment collects application and stack, current hosting, compute, database and size, storage, traffic and growth, availability and performance, security and compliance, and existing costs. It explains suitable AWS migration options.
- Supplementary imports support Docker Compose, Terraform, and Kubernetes YAML. Validate extension, content, and size; parse safely; never execute imported files; defend against path traversal and malicious input.
- Import parsing is read-only and bounded: request bodies are capped at 1 MB, YAML aliases/anchors are rejected, YAML scanning is capped at 20,000 tokens and nesting depth 100, and extracted summary lists are capped. Assessment JSON bodies are capped at 32 KB before parsing. Terraform parser resource stress behavior remains a known review limitation.
- Architecture is genuinely interactive: users can add, edit, move, connect, and inspect components; diagrams explain recommendations and data flow and can be included in reports.
- Phase 5 implementation keeps current and target graphs separate inside each browser-local project. Nodes carry category, role, and rationale; labeled edges describe data flow; architecture JSON export preserves nodes, positions, and connections. AWS palette options are prompts to validate, not final recommendations.
- AWS cost estimates use official AWS Price List data or official bulk files. Keep the initial supported catalog focused on six core profiles: Lambda, Linux/x86 Fargate, S3 Standard, selected Linux/x86 shared-tenancy EC2, EBS gp3, and RDS PostgreSQL Single-AZ with gp3 storage. Use region-specific On-Demand rates; do not add further services unless requested. Never show fabricated or hardcoded prices as real. Unsupported components must be explicit.
- Cost results include service breakdowns, monthly and annual estimates, region, source, effective date, and last successful refresh. Cache source data. USD is the base currency. INR uses a separately sourced exchange rate and displays its source and timestamp; it is never labeled as an AWS price. Disclose taxes, data transfer, assumptions, and exclusions. Do not silently guess unavailable rates.
- Cost analysis compares configurations and usage scenarios without promising savings.
- Migration planning includes sequence, phases, tasks, milestones, dependencies, supported effort estimates, and important considerations.
- Risk and readiness cover compatibility, security, availability, performance, data movement, operations, and cost management, with explanations and practical recommendations.
- Reports include current infrastructure, assessment, target architecture, sourced price breakdown, assumptions, roadmap, risks, and recommendations; provide suitable export.

## Starting technology and architecture

- Frontend: Next.js and TypeScript.
- Backend: Python and FastAPI, separated from the frontend.
- Database: SQLite locally; keep the data model and access layer PostgreSQL-compatible and use proper migrations.
- Proposed data layer: SQLAlchemy with Alembic. Confirm dependency choices during the backend foundation phase.
- Candidate interactive diagram library: React Flow (`@xyflow/react`). Cost breakdowns use native SVG with the same values listed as accessible text; no chart dependency is needed.
- External pricing access must work without AWS credentials. Prefer a backend service that fetches official published data, validates it, and caches it locally.
- Configuration comes from environment variables/application settings. Keep local and future production settings separate. No secrets in source control.

## Phase 1 implementation baseline

- The backend foundation is in `backend/`: `pyproject.toml`, `app/main.py`, `alembic.ini`, and the Alembic environment/template/initial migration under `migrations/`.
- `GET /health` checks API and database connectivity and returns only a generic health result. Structured JSON logs go to stdout; unhandled errors return a generic response.
- `CLOUDROUTE_ENV` supports `development`, `test`, and `production`. `DATABASE_URL` defaults to `sqlite:///./cloudroute.db`; PostgreSQL URLs are normalized to the psycopg 3 driver. `CORS_ORIGINS` defaults to `http://localhost:3000` locally. Production requires PostgreSQL and explicit HTTPS origins. API docs are disabled in production.
- The initial `projects` table stores a UUID string, name, portable JSON project document, and timestamps. Schema changes use Alembic migrations. No project database is committed or created by the migration verification.
- Once dependencies are installed in an approved phase, local backend commands are `uv sync --extra dev`, `uv run alembic upgrade head`, and `uv run uvicorn app.main:app --reload --port 8000`, run from `backend/`.
- At the end of Phase 1, the frontend had not been scaffolded. Phase 2 direction approval and the Phase 3 shell are now complete.

## Phase 2 visual direction preview

- The standalone concept preview is `design/phase-2-directions.html`; it is design exploration, not the application frontend.
- Direction A, Night Route, is a revised dark route-oriented workspace with a bright signal path, clear assessment progress, next steps, and open questions. It is the recommended direction and reflects the user's preference for dark styling without the original Systems Canvas treatment.
- Direction B, Systems Canvas, uses a dark, diagram-centered workbench with a component inspector for architecture-heavy work.
- Both concepts preserve the six-section main navigation and label project details as illustrative. They show no fabricated pricing, savings, or readiness scores.
- The user asked for a more distinctive, expressive UI than the first restrained preview and confirmed dark theme while rejecting the original Systems Canvas look. Night Route was approved for Phase 3 implementation.

## Phase 3 frontend foundation

- The frontend is scaffolded in `frontend/` with Next.js App Router and TypeScript. Dependencies are locked in `frontend/package-lock.json`; the local setup uses no remote font service or required account.
- The responsive Night Route shell has the six agreed main navigation areas, a separate Settings entry, an Overview, and clear local-only storage messaging.
- Projects can be created, reopened, renamed, removed, and restored with Undo. Project documents are stored in browser localStorage on the current device; no example projects or fabricated metrics are seeded.
- Sonner provides accessible action notifications. The create/rename form uses the native dialog element. A route drawing animation explains the migration path on first entry; interactions use short feedback, and reduced-motion preferences are respected.
- At Phase 3 completion, Assessment, Architecture, Cost Analysis, Migration Plan, and Reports had contextual empty workspaces. Phase 4 has since added the assessment workflow described below; the other sections remain in their planned phases.
- Phase 3 is complete. Continue only after approval at the Phase 3 boundary.

## Phase 4 assessment and imports — complete

- The Assessment section collects application and stack, hosting, compute, database and size, storage, monthly request volume, availability/performance needs, security/compliance, and current monthly cost. Answers are saved with the project in browser localStorage.
- `POST /assessment/validate` validates bounded answers. `POST /assessment/recommendations` returns rule-based AWS options to investigate, with reasons and next steps based on the supplied answers. These are not readiness scores or a final architecture.
- `POST /imports/inspect` supports Terraform `.tf` and YAML `.yml`/`.yaml`, including Docker Compose and Kubernetes manifests. It parses text only and never executes or saves the uploaded source. Request bodies are streamed with a strict 1 MB cap, UTF-8 text is required, YAML aliases/anchors are rejected, and the YAML document count and returned summary lists are capped.
- At most ten import summaries per project are stored locally, with filename, timestamp, format, and parser summary. The filename is display metadata only; the server chooses parser format from the extension and does not use the name as a filesystem path.
- The local assessment screen uses the warm charcoal, plum, rose, and saffron Night Route palette. Security review covered bounded bodies, malformed input, YAML alias/token/depth/document limits, and read-only Terraform/YAML parsing. The backend suite passed 18 tests and the frontend TypeScript check passed. Terraform parser CPU/memory stress characterization remains a known limitation.
- Phase 4 is complete. Backend dependencies are installed in `backend/.venv` and locked in `backend/uv.lock`.

## Phase 6 cost analysis — complete, with source-size limitation

- Keep the cost catalog at six profiles: Lambda, Linux/x86 Fargate, S3 Standard, selected Linux/x86 shared-tenancy EC2, EBS gp3, and RDS PostgreSQL Single-AZ with gp3 storage.
- Monthly and 12-month run-rate totals, USD/INR line items, an accessible native SVG breakdown with equivalent text, usage scenarios, and same-service compute comparisons are implemented. Frankfurter is the separate USD/INR reference source.
- Nine pricing contract tests and the frontend TypeScript check passed. Live AWS checks confirmed Lambda, Linux/x86 Fargate, S3 Standard, and RDS PostgreSQL Single-AZ gp3 in all six configured regions. Regional location and product filters match current AWS records.
- EC2 and EBS share AmazonEC2 regional files that are 314–481 MB, above the 40 MB bound. Both profiles fail closed and cannot return estimates until a bounded AWS source or an approved alternative is available. Do not raise the limit to load these files.
- The full backend suite initially stalled under the sandbox at `test_assessment_endpoint_validates_and_returns_recommendations`; all 27 tests passed when rerun outside the sandbox during Phase 8.

## Phase 7 migration planning and reports — complete

- Migration Plan derives six ordered workstreams from saved assessment and target architecture details. Dependencies and task statuses are shown; statuses save with the project. Preliminary person-day bands use one-application planning assumptions and available component/data-volume inputs. They are heuristic ranges, not benchmarked delivery forecasts.
- Readiness signals cover compatibility, security/compliance, availability/performance, data movement, operations, and cost management. Each shows what evidence is present and the next validation step; CloudRoute does not calculate an overall readiness score. Recommendations point to gaps in the saved evidence and target design.
- Reports export Markdown containing assessment, current and target architecture components and labeled flows, saved plan progress, effort bands, readiness/risk signals, recommendations, and a fresh sourced price estimate when usage assumptions are available. The report excludes imported source files and credentials. If the local pricing service or a supported source is unavailable, the report explains that no current estimate was included.
- Frontend TypeScript passed. The desktop and 390 px mobile layouts were visually inspected; a Markdown download was confirmed. Phase 8 completed final QA.

## Phase 8 QA and deployment readiness — complete

- Added `NEXT_PUBLIC_API_BASE_URL` for frontend-to-API configuration with a loopback default for local development; added `frontend/next.config.ts` to pin the Turbopack root and added [DEPLOYMENT.md](DEPLOYMENT.md).
- Browser integration exposed a request-contract mismatch: blank optional text answers were serialized as null although the API expects empty strings. A shared assessment payload builder now sends empty strings for blank text and null for blank numbers. Chrome testing confirmed validation and Docker-based recommendations through the frontend and API.
- Fixed the mobile project-card footer being reset to `position: relative` by a later theme rule. Desktop and 390 px mobile screenshots were reviewed; mobile page width stayed within the viewport and the footer stayed inside its card.
- Tested project creation/removal, assessment validation, recommendation display, and report-export feedback. Removed the temporary smoke-test project. The app is left open in Chrome at `http://127.0.0.1:3000/` and the local API is running at `http://127.0.0.1:8000/` for continued review.
- `npm run typecheck`, `npm run build`, and all 27 backend tests passed. `npm audit` and `uv audit` found no known vulnerabilities after upgrading pytest from 8.4.2 to 9.2.0.
- Browser logs contained one generic Chrome message-channel error during QA; it did not block the successful API requests. EC2/EBS pricing and heuristic effort ranges remain the previously documented limitations.

## Security and deployment requirements

Use bounded, validated inputs; safe parsers; strict upload size/type checks; parameterized database access; safe API request handling; explicit CORS; non-sensitive error messages; structured logs; health checks; and no disclosure of internal paths or secrets. Check dependencies for vulnerabilities and maintain a security checklist with known limitations. Future AWS deployment follows least privilege and requires HTTPS. Keep a practical rollback path and cost-conscious deployment documentation. Do not deploy or configure an AWS account now.

## Explicit constraints

- No Docker or Terraform for development/deployment setup. They may only appear as user-import formats.
- No required AWS account, API key, paid service, or unnecessary infrastructure for core local usage.
- No enterprise scope, team collaboration, complex authentication, or integrations without approval.
- Do not create or install application dependencies until their phase is approved.
- Work phase by phase. At each boundary test the approved scope, review security, update all continuity files, verify saved changes, summarize, and stop for user approval.
- Aim for at most six newly created or modified project files per working session unless the user approves more.
- Before final UI implementation, present two different visual directions with previews and a recommendation; wait for approval.
- After UI implementation, run the app, inspect rendered desktop/mobile views in a browser, capture screenshots, and refine based on what is rendered.
- Final cleanup removes dummy records, fake metrics, fabricated prices/rates, development shortcuts, unused code/dependencies, debug logs, and secrets; then rerun the full test suite.

## Visual direction and skill workflow

The product should feel modern, premium, professional, and distinctive rather than like a generic dashboard. Use clear hierarchy, responsive layouts, accessible interactions, useful motion, interactive diagrams, and honest loading/empty/error states. Avoid repetitive cards and decorative effects without purpose.

Available guidance checked for this project: Anthropic Frontend Design (installed for Codex as `anthropic-frontend-design` to avoid replacing the existing `frontend-design`), Impeccable, Emil Kowalski's design/animation skills, and Vercel Web Interface Guidelines. Apply the relevant guidance during the corresponding design and review phases.

## Phase and context handoff rules

Only work on the approved phase. At handoff, finish the current safe operation, update all five continuity files, verify them, and give the next chat this file plus `BUILD_STATUS.md`, `DECISIONS.md`, `TASKS.md`, and `CHANGELOG.md`. The next chat inspects the actual code and structure before continuing and does not recreate completed work.

No exact context-window percentage is available through the current interface. Do not invent one; use the visible context indicators and hand off near the requested 70% preparation / 75–80% transition points when those indicators are available.
