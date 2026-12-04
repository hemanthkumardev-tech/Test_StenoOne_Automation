# StenoOne Playwright E2E Automation Suite

End-to-end UI, API, and RBAC/Security regression tests for **StenoOne** ([dev.steno.one](https://dev.steno.one)) built with [Playwright](https://playwright.dev/).

---

## 1. Prerequisites

- **Node.js 20+** (`node -v`)
- **npm 10+** (`npm -v`)
- Access to a StenoOne environment (default: `https://dev.steno.one`) with three test accounts configured across **two distinct real organizations** (see Section 3).

---

## 2. Installation (Fresh Clone)

```bash
git clone https://github.com/hemanthkumardev-tech/Test_StenoOne_Automation.git
cd Test_StenoOne_Automation
npm ci
npx playwright install --with-deps chromium
```

*(On Windows, `npx playwright install chromium` is sufficient.)*

---

## 3. Environment Configuration (`.env`)

Copy `.env.example` to `.env` in the repository root (`.env` is gitignored):

```bash
cp .env.example .env
```

Fill in real credentials for each persona:

| Variable | Required By | Account / Tenant Role |
| :--- | :--- | :--- |
| `BASE_URL` | All suites | Target app URL (default: `https://dev.steno.one`). |
| `STENO_EMAIL` / `STENO_PASSWORD` | Auth setup (`user.json` & `orgadmin.json`), Login, Dashboard, Organizations, RBAC (`15_rbac`, `16_matrix`) | **Organization Admin — Tenant A** (e.g., `TestOrgDemo`). |
| `SYNC_ADMIN_EMAIL` / `SYNC_ADMIN_PASSWORD` | Auth setup (`sync_admin.json`), Cases, Publish, Sync, Repository Link, RBAC (`15_rbac`, `CASE-API-007`) | **Organization Admin — Tenant B** (e.g., `NNXOrg`) with **Publish** and **Sync** product seats enabled. **Must be a different organization than Tenant A** so real cross-tenant isolation tests work. |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` | Auth setup (`superadmin.json`), Multi-role RBAC (`16_matrix_rbac_multi_role.spec.js`) | **Platform SuperAdmin** with access to global Organizations, Products, Platform Settings, and ASR Gateway. |
| `ORGANIZATIONADMIN_EMAIL` / `ORGANIZATIONADMIN_PASSWORD` | Fallback in Cases suites | Optional fallback Org Admin credentials. |
| `SYNC_TARGET_JOB_ID` | `sync_send_to_e2e.spec.js` | Optional override for the pre-processed Sync job UUID (defaults to `dd14d82d-0e78-4b22-8806-dc6ffd6198de`). |
| `TEST_ASSETS_DIR` | `sync_workflows_e2e.spec.js` | Optional path to local Sync media/transcript assets directory containing `transcript/` (`Sullivan.txt`, `eberline.mdb`) and `media/` (`Sullivan2.mp4`, `eberline.mpg`). |

### How Authentication Works
- `tests/auth.setup.js` runs as the `setup` project before browser tests and saves Playwright storage states under `.auth/` (`user.json`, `orgadmin.json`, `superadmin.json`, `sync_admin.json` — all gitignored).
- Shared session helpers live in [`helpers/authHelper.js`](helpers/authHelper.js) (reused across Publish, Sync, and Cases specs) and [`helpers/tenantContext.js`](helpers/tenantContext.js) (dynamically resolves real Tenant A & Tenant B UUIDs, Bearer tokens, and sample Case IDs for RBAC tests).

---

## 4. Required Pre-Existing Test Data

Some workflows expect specific seeded records in the target environment before running. If setting up a brand-new environment, create these records once:

| Suite | Expected Data in StenoOne | Notes |
| :--- | :--- | :--- |
| **Publish (`tests/publish/*.spec.js`)** | **Self-contained (no pre-existing Case required).** Requires an active **Publish** product instance on **`SYNC_ADMIN` (Tenant B)**. | Each Publish spec uses `helpers/publishTestSetup.js` to create a fresh Publish-enabled Case + Job in `beforeAll`, upload fixtures from `test-data/publish_assets/Publish_Test_Assets/`, and delete both Job & Case in `afterAll`. |
| **Sync Editor UI, Send To & Repository Link (`sync_editor_ui.spec.js`, `sync_send_to_e2e.spec.js`, `repository_link.spec.js`)** | A completed Sync Job under **`SYNC_ADMIN` (Tenant B)**: **`Case_PW_7492`** ➔ Job **`dd14d82d-0e78-4b22-8806-dc6ffd6198de`** with aligned transcript (`Sullivan_15min.txt`), media (`Sullivan_15min.mpg`), exhibits, and active Repository Links enabled. | `sync_send_to_e2e.spec.js` supports overriding the Job UUID via `SYNC_TARGET_JOB_ID`. |
| **Sync End-to-End Workflows (`sync_workflows_e2e.spec.js`)** | Local media/transcript files at `TEST_ASSETS_DIR`: `transcript/Sullivan.txt`, `transcript/eberline.mdb`, `media/Sullivan2.mp4`, `media/eberline.mpg`. | Creates fresh timestamped cases/jobs per run. |
| **RBAC & Cross-Tenant Security (`15_rbac_and_security.spec.js`, `16_matrix_rbac_multi_role.spec.js`, `CASE-API-007`)** | **Two distinct active organizations** (`STENO_EMAIL` = Tenant A, `SYNC_ADMIN_EMAIL` = Tenant B), each with **at least 1 active Case**. | Org UUIDs and target Case UUIDs are resolved dynamically at runtime — no hardcoded UUIDs required. |
| **Organizations (`03_organisations.spec.js`)** | Tenant A (`TestOrgDemo`) with sub-organizations (`Team`, `TestOrgDemoSub`), departments (`it`, `steno`, `TestOrgDemoSub_Dep1`), and product instances allocated. | Validates org hierarchy, sub-orgs, users, roles, and seat allocation limits. |

> **Test Data Cleanup Note:** The consolidated Cases suites (`tests/cases/`) clean up the cases they create at the end of each run. Publish and Sync workflows create timestamped jobs (`Job_PUB_*`, `Job_PW_*`) under their dedicated cases.

---

## 5. Project Structure

```text
├── .github/workflows/playwright.yml   # GitHub Actions CI pipeline
├── helpers/
│   ├── authHelper.js                  # Shared authentication & context helper (Publish, Sync, Cases)
│   ├── tenantContext.js               # Dynamic real-tenant resolver for RBAC & cross-tenant tests
│   └── evidenceCapture.js             # Step screenshot proof helper
├── pages/                             # Page Object Models (Login, Dashboard, Organizations, Cases, Jobs, Publish, SyncGenerator)
├── test-data/publish_assets/          # Committed Publish fixtures (transcripts, stamps, signatures, exhibits, certificates)
├── tests/
│   ├── auth.setup.js                  # Authenticates orgadmin, superadmin, and sync_admin sessions
│   ├── 01_login.spec.js               # Login form & auth validation suite (+ emptylogin, invalid, Passwordvisibility, refreshafterlogin, successfull-redirection)
│   ├── 02_dashboard.spec.js           # Dashboard KPIs & navigation (+ dasboard-elements)
│   ├── 03_organisations.spec.js       # Organization management, hierarchy, users, roles, seats
│   ├── 05_create_job.spec.js          # Job creation & details (+ artifacts, repository_link)
│   ├── 15_rbac_and_security.spec.js   # Cross-tenant IDOR, vertical privilege escalation & auth enforcement (TC073–TC080)
│   ├── 16_matrix_rbac_multi_role.spec.js # SuperAdmin vs Org Admin role matrix verification (TC081–TC087)
│   ├── cases/
│   │   ├── cases_ui_regression.spec.js  # Cases end-to-end UI business flow (CASE-UI-001 – CASE-UI-016)
│   │   └── cases_api_regression.spec.js # Cases API contract, schema, IDOR & audit validation (CASE-API-001 – CASE-API-009)
│   ├── publish/
│   │   ├── publish_01_transcript_workflow.spec.js
│   │   ├── publish_02_signatures_stamps_workflow.spec.js
│   │   ├── publish_03_exhibits_workflow.spec.js
│   │   ├── publish_04_bookmarks_workflow.spec.js
│   │   └── publish_05_output_delivery_workflow.spec.js
│   ├── sync_editor_ui.spec.js         # Sync Generator Setup & Editor UI/player regression
│   ├── sync_send_to_e2e.spec.js       # Sync Send-To publication & recipient delivery
│   └── sync_workflows_e2e.spec.js     # Sync MP4/MPG end-to-end alignment workflows
├── playwright.config.js               # Workers=1, retries=2 in CI, setup -> chromium dependency
└── package.json                       # npm run scripts
```

---

## 6. Running the Test Suites

Always run with `--workers=1` (already configured in `playwright.config.js` and all `npm` scripts) to avoid session clashes between browser contexts.

### Authenticate / Refresh Saved Sessions
```bash
npx playwright test tests/auth.setup.js
```

### Run Individual Suites

| Suite | Command | What It Runs |
| :--- | :--- | :--- |
| **Full Suite (All Specs + Auth Setup)** | `npm run test:all` | Runs `auth.setup.js` followed by every spec in `tests/`. |
| **Cases Suite (UI + API)** | `npm run cases` *(or `npm run test:cases`)* | Runs `tests/cases/cases_api_regression.spec.js` and `tests/cases/cases_ui_regression.spec.js` (25 tests). |
| **Cases UI Only / API Only** | `npm run cases:ui` / `npm run cases:api` | Runs only the UI (16 tests) or API (9 tests) Cases spec. |
| **RBAC & Security Suite** | `npm run test:rbac` | Runs `auth.setup.js`, `tests/15_rbac_and_security.spec.js`, and `tests/16_matrix_rbac_multi_role.spec.js` (15 security tests). |
| **Publish Suite** | `npm run test:publish` *(or `npm run test:publish:deps` to refresh auth first)* | Runs all 5 Publish business workflow specs under `tests/publish/`. |
| **Sync Generator Suite** | `npm run test:sync` | Runs `sync_workflows_e2e`, `sync_editor_ui`, and `sync_send_to_e2e`. |
| **Sync Sub-Suites** | `npm run test:sync:ui` / `npm run test:sync:send` / `npm run test:sync:workflows` | Runs an individual Sync spec file. |

### Run a Single Test Case with Trace Proof
Include the trailing colon (`:`) when grepping a test ID so it doesn't match the `describe` block range:

```bash
npx playwright test tests/15_rbac_and_security.spec.js -g "TC073:" --no-deps --workers=1 --trace on
```

### View the HTML Test Report & Traces
```bash
npm run report:show
```

---

## 7. GitHub Actions CI Setup

The workflow in [`.github/workflows/playwright.yml`](.github/workflows/playwright.yml) runs on `push` to `main`, `pull_request`, nightly schedule, and manual `workflow_dispatch`.

Configure these **Repository Secrets** under **GitHub ➔ Settings ➔ Secrets and variables ➔ Actions**:
- `BASE_URL` *(optional; defaults to `https://dev.steno.one/`)*
- `STENO_EMAIL` & `STENO_PASSWORD` *(Tenant A Org Admin)*
- `SYNC_ADMIN_EMAIL` & `SYNC_ADMIN_PASSWORD` *(Tenant B Org Admin)*
- `SUPERADMIN_EMAIL` & `SUPERADMIN_PASSWORD` *(Platform SuperAdmin)*
- `ORGANIZATIONADMIN_EMAIL` & `ORGANIZATIONADMIN_PASSWORD` *(Optional Org Admin fallback)*

After each CI run, Playwright's HTML report (`playwright-html-report`) and proof screenshots (`publish-evidence-proofs`) are uploaded as downloadable GitHub Actions artifacts (retained for 14 days).
