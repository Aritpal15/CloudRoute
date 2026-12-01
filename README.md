# CloudRoute

CloudRoute is a local-first migration planning studio for teams evaluating a move to AWS. It brings infrastructure discovery, migration options, architecture sketches, sourced cost estimates, a phased plan, and an exportable report into one browser workspace. You do not need an AWS account or AWS credentials to use the local application.

> **Demonstration data:** The screenshots below show the clearly labeled `Northstar Commerce (Demo)` project. Its example assessment answers are illustrative. The displayed cost is calculated from live published pricing data and the entered example usage; it is not a quote or budget recommendation.

![CloudRoute overview with the Northstar Commerce demo project](screenshots/overview.png)

## The problem CloudRoute solves

Migration planning often starts with scattered infrastructure notes, uncertain service choices, and cost figures that are difficult to compare. CloudRoute gives a project one place to record the current environment, identify questions to resolve, sketch a candidate AWS design, explore a bounded estimate, and turn the saved evidence into a practical sequence of work. It is a planning aid: engineers still need to validate compatibility, security, availability, and production requirements before committing to a design.

## What you can do

- Create and manage migration projects stored in the current browser.
- Record a guided assessment of the application, runtime, database, storage, traffic, availability, security, compliance, and current cost.
- Inspect Terraform, Docker Compose, and Kubernetes YAML text for a short summary. Imports are parsed without execution; source files are not retained.
- Get explainable, rule-based AWS options to investigate from assessment answers.
- Map separate current and AWS target architectures with editable components and labeled data flows.
- Estimate a single supported AWS service profile from regional On-Demand list rates, review line items and assumptions, and compare selected configurations or usage scenarios.
- Build a dependency-ordered migration roadmap with editable task status, preliminary effort bands, evidence-based readiness topics, and suggested next checks.
- Export a Markdown migration report containing saved project details and a fresh sourced estimate when the pricing service is available.

## Main application areas

| Area | What it does |
| --- | --- |
| **Overview** | Opens the current project, summarizes the workspace, and provides a starting point for the assessment. |
| **Assessment** | Captures the current application and infrastructure, validates answers, shows options to investigate, and accepts supported configuration text imports. |
| **Architecture** | Maintains distinct current and AWS target diagrams. Add, rename, inspect, reposition, connect, and remove components; export a diagram as JSON. |
| **Cost Analysis** | Calculates a workload profile from published regional rates, shows monthly and 12-month run-rate line items, scenario volumes, and selected configuration comparisons. |
| **Migration Plan** | Turns saved assessment and target-design details into six ordered workstreams, task dependencies, editable statuses, planning effort bands, and readiness/risk prompts. |
| **Reports** | Exports a Markdown brief with the assessment, diagrams and flows, plan, readiness topics, recommendations, and a fresh cost estimate when available. |
| **Settings** | Shows local workspace and appearance information. It is separate from the main navigation. |

## How to use CloudRoute

1. **Create a migration project.** Open the Overview and choose **Create your first project** or **New project**. Give it a name. The project is saved in this browser on this device; no account is required.
2. **Complete the assessment.** Open **Assessment** and fill in what you know about the application and stack, hosting, compute, database and size, file storage, monthly requests, availability and performance goals, security and compliance, and current monthly cost. Use **Validate Assessment** to check the fields. **Explore Migration Options** returns suggestions with reasons and follow-up questions; they are options to investigate, not a readiness score or a final design.
3. **Optionally inspect configuration text.** In Assessment, select a `.tf`, `.yml`, or `.yaml` file to summarize Terraform resources, Docker Compose services, or Kubernetes resource kinds. CloudRoute does not run or save the file contents. Imports are limited to 1 MB.
4. **Design the architecture.** Open **Architecture**. Add components to the **Current system** and **AWS target** canvases, rename them to match the real environment, and add rationale. Drag nodes to organize the diagram and connect their handles to describe data flow. AWS palette entries are candidate building blocks; verify their fit and regional availability before treating them as decisions. Export either view as JSON when needed.
5. **Analyse a representative cost profile.** Open **Cost Analysis**, choose a service profile and AWS Region, enter the usage assumptions, then calculate the estimate. Review the rate source, effective date, refresh time, assumptions, and excluded charges. Estimates describe only the selected profile; they do not total every component in the architecture. Usage scenarios and configuration comparisons are comparisons of the entered assumptions, not savings promises.
6. **Prepare the migration plan.** Open **Migration Plan** after capturing the assessment and target design. Review the ordered workstreams, dependencies, preliminary effort bands, readiness evidence, risks, and next checks. Update work item statuses as planning progresses. Effort bands are heuristic planning prompts, not delivery forecasts.
7. **Export a report.** Open **Reports** and choose **Export migration report (.md)**. Include a fresh cost estimate when available. The downloaded Markdown brief combines the project’s assessment, current and target diagrams, plan status, effort bands, readiness and risk signals, and recommendations. Imported source files and credentials are excluded.

## AWS pricing methodology

CloudRoute estimates one supported service profile at a time from the public AWS Price List bulk offer files hosted at `pricing.us-east-1.amazonaws.com`. The backend selects the requested Region and filters offer records for the profile’s product attributes and On-Demand terms—for example, operating system, CPU architecture, tenancy, database engine/deployment, storage type, usage unit, and first published rate tier. It records the price effective date, the source URL, and the successful fetch time with the result. Price source bytes are cached in memory for up to six hours per API process and are bounded by a 40 MB reader limit. No AWS account, credentials, or AWS API key is used.

The estimate applies the selected rate to the quantities entered in Cost Analysis. The annual amount is a 12× run rate of the entered month, not a forecast of variable usage. Coverage and exclusions vary by service: for example, Lambda uses request and GB-second charges; Fargate uses Linux/x86 vCPU-hour and GB-hour charges; S3 Standard and EBS gp3 use storage GB-months; RDS PostgreSQL includes Single-AZ instance-hours and gp3 storage. See each result’s assumptions for what is omitted. Estimates are gross list-rate calculations; they are not AWS bills, quotes, or savings guarantees.

**Supported cost profiles:**

- AWS Lambda, x86 request and duration usage.
- Amazon ECS on AWS Fargate, Linux/x86 vCPU and memory usage.
- Amazon S3 Standard storage.
- Amazon EC2, selected Linux/x86 shared-tenancy On-Demand instance types.
- Amazon EBS gp3 provisioned storage.
- Amazon RDS for PostgreSQL, Single-AZ instance and gp3 storage for selected classes.

The EC2 and EBS profiles are present in the current selector, but their shared AmazonEC2 regional offer files are larger than CloudRoute’s 40 MB download bound. The estimator fails closed for those profiles until a suitably bounded official source is available. Do not treat those profiles as priced estimates. Unsupported services and unavailable rates are not silently assigned a price.

**Regions configured in the current pricing service:**

| Region | Location |
| --- | --- |
| `us-east-1` | US East (N. Virginia) |
| `us-west-2` | US West (Oregon) |
| `eu-west-1` | Europe (Ireland) |
| `eu-central-1` | Europe (Frankfurt) |
| `ap-south-1` | Asia Pacific (Mumbai) |
| `ap-southeast-1` | Asia Pacific (Singapore) |

Lambda, Fargate, S3 Standard, and RDS PostgreSQL pricing records were verified in all six configured regions during implementation. EC2 and EBS remain unavailable as described above. AWS pricing is subject to change; CloudRoute fetches current published files and displays the selected record’s effective date.

### USD and INR

USD is the base estimate currency and uses the AWS published rate. INR is a separate reference conversion using the latest USD/INR rate returned by the Frankfurter API (`api.frankfurter.dev`). The result identifies the FX rate and date separately from the AWS price source. INR is not an AWS price, a guaranteed exchange rate, or a settlement amount. If either source is unavailable or unsupported, CloudRoute reports the problem rather than inventing a rate.

### Important pricing exclusions

Depending on the profile, estimates may omit taxes, free-tier benefits, tiered discounts above the first published tier, data transfer, request or retrieval charges, backups, snapshots, multi-AZ, support, public IPv4, extra IOPS or throughput, attached storage, and other AWS services. Fargate task size combinations also need validation. Review the assumptions shown with each calculated result before using it in a budget.

## Technology and architecture

- **Frontend:** Next.js App Router, React, and TypeScript. React Flow (`@xyflow/react`) powers the architecture workbench; the cost breakdown uses native SVG with text equivalents.
- **Backend:** Python 3.11+, FastAPI, Pydantic, SQLAlchemy, Alembic, PyYAML, and `python-hcl2`.
- **Project state:** Assessment, architecture, pricing assumptions, task statuses, and project metadata are stored in browser `localStorage`. The current screens do not send project documents to the API or persist them in the database.
- **API:** The separate FastAPI service validates assessments, returns rule-based suggestions, parses bounded import text, checks health, and fetches/caches public price and FX data. Its SQLAlchemy/Alembic SQLite default and PostgreSQL-compatible project model are groundwork for future server-side project persistence; current browser projects do not use that database.
- **Local services:** Next.js runs on port `3000` and the API on port `8000` by default. The frontend uses `NEXT_PUBLIC_API_BASE_URL` to reach the API.

The user interface calls the API for assessment validation and suggestions, configuration inspection, health checks, and pricing. Project workspaces remain in the browser. The backend database migration is not yet connected to the browser’s project lifecycle.

## Security and privacy

- Projects remain in the browser profile’s local storage. They are not synchronized, backed up, or available in another browser or device.
- AWS credentials and AWS accounts are not required. There is no authentication or multi-user access control in the current application.
- Assessment input and configuration uploads are bounded and validated. Uploads are parsed as UTF-8 text only, never executed, and not retained as source files. YAML aliases/anchors are rejected and token, nesting, document, and output-summary limits are applied.
- Price requests use fixed HTTPS source hosts, validate supported product and region attributes, and fail closed when data is too large, ambiguous, malformed, or unavailable.
- The API avoids returning submitted values in validation errors, uses generic unexpected-error messages, structured logs, explicit CORS origins, and a database health check. Production mode requires PostgreSQL and explicit HTTPS CORS origins and disables API documentation endpoints.
- Do not enter credentials, secrets, or sensitive customer data in a demo project. Review the hosting and data-retention model before deploying the application for real workloads.

## Current limitations and future deployment

- Projects are local to one browser and are not synced or backed up. The backend project table and migrations are foundations only.
- The pricing catalog covers a small set of service profiles. EC2 and EBS estimates currently fail closed because the official shared offer files exceed the bounded reader. The estimate is not a full architecture bill.
- Assessment suggestions are rule-based. Architecture entries are advisory. Readiness is evidence-based by topic, without an overall score. Migration effort ranges are heuristic, early planning bands.
- The Terraform parser has not received separate CPU/memory stress characterization. Do not treat imported files as safe execution inputs; CloudRoute only parses bounded text.
- Production hosting is not provisioned by this repository. A future deployment can run the Next.js server on a Node-compatible host and FastAPI behind HTTPS, with PostgreSQL, explicit CORS, secret-manager supplied database credentials, backups, health checks, and operational monitoring. [`DEPLOYMENT.md`](DEPLOYMENT.md) describes the configuration groundwork. A production release should also decide whether browser-only project storage meets its data retention and recovery needs.

## Screenshots

These are captures of the running application using the clearly identified `Northstar Commerce (Demo)` project. The assessment answers are illustrative; no project is pre-seeded by the application.

| Overview | Migration Assessment |
| --- | --- |
| ![Overview](screenshots/overview.png) | ![Migration Assessment](screenshots/assessment.png) |

| Architecture Designer | Cost Analysis |
| --- | --- |
| ![Architecture Designer](screenshots/architecture.png) | ![Cost Analysis](screenshots/cost-analysis.png) |

## Installation and local development

### Prerequisites

- Node.js and npm (the frontend dependencies are locked in `frontend/package-lock.json`).
- Python 3.11 or newer and [uv](https://docs.astral.sh/uv/).
- No AWS account, credentials, or local database server is required for the current browser-stored project workflow. Public AWS and FX pricing sources are needed for live cost estimates.

### Start the API

In one terminal, from the repository root:

```powershell
cd backend
uv sync --frozen --extra dev
uv run uvicorn app.main:app --reload --port 8000
```

The API uses SQLite at `./cloudroute.db` by default when database-backed features are used. To initialize the schema for future API project persistence, run `uv run alembic upgrade head` from `backend/`.

### Start the frontend

In a second terminal, from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The frontend defaults to the API at `http://127.0.0.1:8000`. Set `NEXT_PUBLIC_API_BASE_URL` at build time if the API uses another origin. Do not put secrets in this public frontend variable.

### Checks

From `frontend/`:

```powershell
npm run typecheck
npm run build
```

From `backend/`:

```powershell
uv run pytest
```

## License

CloudRoute is released under the MIT License. See [`LICENSE`](LICENSE).
