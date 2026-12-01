# Tasks

## Current

- [x] Phase 1: establish continuity files, Git repository, backend package/configuration, FastAPI health endpoint, saved-project model, and Alembic baseline.
- [x] Phase 1 boundary approved by the user's instruction to resume Phase 2.

## Planned phases — each requires approval at its boundary

1. [x] **Phase 2 — Visual direction exploration:** prepared two distinct previews in `design/phase-2-directions.html`; revised the recommendation to dark Night Route based on user feedback and received approval to proceed.
2. [x] **Phase 3 — Frontend foundation, app shell, and saved projects:** scaffolded Next.js and built six-section navigation, Overview, Settings access, and local project create/open/rename/remove/undo workflows in `frontend/`.
3. [x] **Phase 4 — Assessment and imports:** bounded guided assessment, answer-based recommendations, saved import summaries, safe YAML/Terraform inspection, adversarial-input coverage, and security review completed. Backend suite: 18 passed; frontend TypeScript check passed. Waiting for approval at the Phase 5 boundary.
4. [x] **Phase 5 — Architecture designer:** added separate current and AWS target canvases, editable/movable components, handle-based labeled connections, component and flow explanations, local persistence, and JSON export. AWS target palette includes service options with fit-validation notes. Focused code review is complete; JSON export URL cleanup now waits for the browser download to start. Frontend TypeScript check passed.
5. [x] **Phase 6 — AWS pricing and cost analysis:** monthly and annual USD/INR line items, disclosed sources/effective/refresh dates/exclusions, accessible SVG breakdown, usage scenarios, and same-service comparisons are implemented. Live AWS checks passed for Lambda, Linux/x86 Fargate, S3 Standard, and RDS PostgreSQL Single-AZ gp3 in all six supported regions. Regional location and current Lambda/Fargate filters were corrected. Nine focused pricing tests passed; frontend TypeScript passed. **Known limitation:** EC2 and EBS share AmazonEC2 regional offer files of 314–481 MB, above the bounded 40 MB reader; these profiles fail closed and do not return estimates. The full suite later passed during Phase 8 outside the sandbox.
6. [x] **Phase 7 — Migration planning, risk, readiness, and reports:** added six dependency-ordered workstreams with editable statuses saved per project; preliminary person-day bands with explicit heuristic limitations; evidence-based readiness signals across six risk areas with no aggregate score; input-derived recommendations; and Markdown report export covering assessment, current/target architecture and flows, cost, plan, risks, and next steps. Report requests a fresh published estimate when saved usage assumptions are available and excludes imported source files and credentials. Frontend TypeScript passed; desktop/390 px mobile browser review had no console errors; Markdown download confirmed. Phase 8 completed final QA.
7. [x] **Phase 8 — QA and deployment readiness:** made the frontend API origin configurable, corrected assessment payloads to match the API schema, and fixed a mobile project-card footer overflow. Added deployment instructions in `DEPLOYMENT.md`. Browser review covered desktop and 390 px mobile; the mobile page had no page-wide overflow. Project creation/removal, assessment validation, recommendations, and report export feedback were exercised. Backend suite: 27 passed; frontend typecheck and production build passed. npm and uv audits found no known vulnerabilities after upgrading pytest to 9.2.0.

## Open work

- Before treating EC2/EBS as supported, identify a bounded AWS source for their rates or get approval for a different approach. Their current regional files exceed the 40 MB reader bound. Further catalog expansion is out of scope unless requested.
- Effort ranges in Phase 7 are early heuristics for one application, not benchmarked delivery forecasts. Validate them with the delivery team before using them to schedule work.
