# Changelog

## 2026-12-01 — Phase 8 complete

- Made the browser API origin configurable with `NEXT_PUBLIC_API_BASE_URL`, added the Next.js app root configuration, and documented frontend/API deployment setup in `DEPLOYMENT.md`.
- Corrected assessment request serialization so blank optional text values match the API schema; frontend-to-API validation and Docker recommendations passed in Chrome.
- Fixed the mobile project-card footer positioning. Desktop and 390 px mobile screenshots were reviewed; the mobile card and document no longer overflow horizontally.
- Exercised local project create/remove, assessment validation, recommendations, and report-export feedback. Removed the temporary smoke-test project and left the app open in Chrome.
- Updated pytest to 9.2.0 after the audit found two advisories in 8.4.2. `npm audit` and `uv audit` now report no known vulnerabilities. Final checks passed: 27 backend tests, `npm run typecheck`, and `npm run build`.
- One generic Chrome message-channel error appeared in browser logs during the assessment flow; API responses succeeded after the payload fix.

## 2026-12-01 — Phase 7 complete and handoff

- Added a project-aware Migration Plan with six ordered workstreams, dependencies, locally saved statuses, evidence-based readiness signals, and next actions.
- Added early person-day planning bands with visible assumptions and a warning that the ranges are heuristic, not benchmarked delivery forecasts. No single readiness score is presented.
- Added Markdown report export with assessment, current/target architecture and flows, plan progress, risk/readiness notes, recommendations, and a fresh sourced cost estimate when available. Imported source files and credentials are excluded.
- Frontend TypeScript passed. Desktop and 390 px mobile screens were reviewed; report download succeeded. Phase 8 completed final QA.

## 2026-12-01 — Phase 6 complete and handoff

- Corrected live AWS Price List location matching for Europe and Lambda/Fargate product filters for current offer records.
- Verified Lambda, Linux/x86 Fargate, S3 Standard, and RDS PostgreSQL Single-AZ gp3 rates against live files in all six supported regions. Nine focused pricing tests passed; frontend TypeScript check passed.
- Checked current regional source sizes: AmazonEC2 files range from 314 to 481 MB, exceeding the 40 MB bounded reader. EC2 and EBS therefore fail closed and remain unavailable until a bounded public source or approved alternative exists. The reader limit was retained.
- Phase 6 is complete at this boundary; Phase 7 awaits user approval. The full backend suite remains incomplete after its earlier stall.

## 2026-11-30 — Phase 6 estimates and handoff checkpoint

- Kept the pricing catalog focused on six core profiles and added RDS PostgreSQL Single-AZ compute and gp3 storage pricing.
- Added annual USD/INR totals and line-item run rates, native SVG cost breakdowns with equivalent text, and same-service compute comparisons. Pricing filters reject conflicting rates instead of choosing a lower match silently.
- Added pricing contract tests for all six profile filters, Lambda source extraction, annualized line items, RDS estimates, and conflicting rates. Nine pricing tests passed; `npm exec tsc -- --noEmit` passed.
- A live AWS `us-east-1` RDS offer check confirmed PostgreSQL Single-AZ `db.m5.large` at $0.178/Hr and General Purpose-GP3 storage at $0.115/GB-Mo. The other service/region offer checks remain open. AWS documents regional bulk offer files as the source for On-Demand prices ([bulk price list files](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/using-the-aws-price-list-bulk-api-fetching-price-list-files-manually.html), [RDS billing components](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/User_DBInstanceBilling.html)).
- The full backend suite stalled at `test_assessment_endpoint_validates_and_returns_recommendations` and was stopped; record this as incomplete, not as a pass.

## 2026-11-30 — Phase 6 pricing expanded

- Added sourced On-Demand estimates for selected Linux/x86 shared-tenancy EC2 instance types, with instance count and monthly running hours as saved assumptions.
- Kept EBS, transfer, public IPv4, tax, and attached services outside the EC2 estimate and disclosed those exclusions.
- AWS documents regional bulk offer files as a source for current service prices and On-Demand terms: [finding prices in service price list files](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/finding-prices-in-service-price-list-files.html) and [fetching price list files manually](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/using-the-aws-price-list-bulk-api-fetching-price-list-files-manually.html).
- No tests or checks were run, per project instruction. Further expansion pauses at the six-file checkpoint.

## 2026-11-30 — Phase 6 storage coverage expanded

- Added Amazon EBS gp3 provisioned-capacity estimates from the regional EC2 On-Demand offer file and exposed the GB-month assumption in Cost Analysis.
- Disclosed excluded EBS performance add-ons and snapshots. No tests or checks were run; the fourth six-file checkpoint is complete.

## 2026-11-30 — Phase 4 assessment and imports continued

- Added explainable assessment recommendations that use supplied infrastructure answers and include validation needs and practical next steps; they are framed as options to investigate, not scores or final architecture.
- Saved bounded import summaries with local projects while keeping source files unsaved and unexecuted.
- Streamed import request bodies with a strict 1 MB cap, retained safe YAML parsing and alias/anchor rejection, and capped returned YAML summary lists.
- Refined the assessment form and import history with the existing warm charcoal, plum, rose, and saffron Night Route theme, responsive layout, and accessible busy/status feedback.
- Tests were not run, per user instruction. Security review, adversarial-input coverage, and Phase 4 validation remain open.

## 2026-11-30 — Phase 4 security review resumed

- Added YAML token-count and collection-nesting bounds before safe document loading, supplementing the 1 MB body cap and alias/anchor rejection.
- Reviewed import handling: filenames are used only to choose the parser and are never used as filesystem paths; imported configuration is parsed without execution or source retention.
- Terraform parsing remains byte-bounded but has not received separate parser resource stress validation. Tests and checks were not run, per user instruction.

## 2026-11-30 — Phase 4 completed

- Capped streamed assessment JSON bodies at 32 KB and rejected unknown fields; aligned frontend text limits with the API schema.
- Added 18 backend tests covering assessment validation, valid recommendations, safe YAML/Terraform summaries, malformed input, and adversarial upload limits including chunked bodies without Content-Length and unsafe YAML tags.
- Corrected the development `httpx2` version range, generated `backend/uv.lock`, and installed dependencies in the ignored project virtual environment.
- Backend test suite passed (18 tests); frontend `npx tsc --noEmit` passed. Phase 4 security review completed with Terraform parser CPU/memory stress characterization recorded as a limitation.
- Phase 4 is complete. Phase 5 was subsequently approved and started; see the Phase 5 entry below.

## 2026-11-30 — Phase 5 architecture designer started

- Added React Flow 13 and built separate current-system and AWS-target canvases with editable components, drag positioning, labeled connections, explanations, and JSON export.
- Saved graph content with each browser-local project and kept the two architecture states independent.
- Added AWS palette options and fit-validation notes; retained visible React Flow attribution.
- Frontend TypeScript check passed. Desktop and mobile layouts, state persistence, and live handle connections were inspected in the browser. Phase 5 remains in progress; Phase 6 is not started.

## 2026-11-30 — Phase 5 architecture designer completed

- Focused code review fixed JSON export object URL cleanup to allow the browser download to start before revocation.
- Frontend `npx tsc --noEmit` passed. Phase 5 is complete; Phase 6 remains gated on explicit approval.

## 2026-11-30 — Phase 4 implementation started

- Added a project-local guided assessment form that saves answers in browser storage.
- Added bounded FastAPI assessment validation and read-only configuration inspection for YAML and Terraform text; imports are never executed.
- Declared PyYAML and python-hcl2 for safe-format parsing.
- This slice has not been run or tested; Phase 4 remains in progress.

## 2026-11-30 — Phase 1 backend foundation

- Initialized a local Git repository.
- Added the five continuity files describing product requirements, phase state, decisions, tasks, and changes.
- Added ignore rules for secrets, local state, generated files, and runtime artifacts.
- Installed missing design guidance globally for Codex while preserving existing same-name skills.
- Added the FastAPI backend package definition and environment-driven API, SQLite/PostgreSQL engine, JSON logs, health endpoint, and secure error handling.
- Added an Alembic baseline and portable saved-project table migration.
- Added production checks for PostgreSQL and explicit HTTPS CORS origins.
- Verified health/CORS/error handling, migration upgrade and downgrade, project persistence, and production configuration with ephemeral test dependencies and a temporary SQLite database.
- No project dependencies were installed, no persistent database or sample data was created, and no AWS resources were configured.

## 2026-11-30 — Phase 2 visual direction exploration

- Added a standalone responsive preview for Route Map and Systems Canvas, two distinct CloudRoute visual directions.
- Recommended Route Map for its clear assessment-led migration journey; approval is pending.
- Preserved the six-section navigation and labeled sample project content as illustrative; omitted fabricated cost and readiness figures.
- No application frontend or dependencies were scaffolded.
- Revised the recommended concept to Night Route after user feedback: dark theme, stronger visual character, and a route-focused layout rather than the original canvas treatment. The user approved proceeding with this direction in Phase 3.

## 2026-11-30 — Phase 3 frontend foundation

- Scaffolded the Next.js App Router and TypeScript frontend with a responsive dark Night Route shell.
- Added the six main sections, separate Settings access, local-first Overview, and contextual workspace states without fabricated project metrics.
- Added browser-local project creation, reopening, rename, removal, and undo; action notifications use Sonner.
- Added a one-time route drawing effect, dialog and button feedback, keyboard focus styling, and reduced-motion behavior.
- TypeScript check passed; the desktop overview and project dialog were inspected in Chrome. Full mobile and workflow validation remains in the final QA phase.
