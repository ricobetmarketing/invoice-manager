# LEDGER — Complete Edition
A static HTML/CSS/JavaScript finance workspace with Cloudflare Pages Functions, D1 and private R2. This release replaces the previous local-storage invoice-manager prototype; no earlier ZIP files are needed. **Do not copy the old prototype HTML or its sample data into this release.** No confidential inputs are bundled.

## 1. Deploy once to your existing project
Your confirmed resources:
- GitHub: `ricobetmarketing/invoice-manager`
- Cloudflare Pages: `invoice-manager` (existing project; keep the current project and Access application)
- D1: `invoice-manager-db`, binding `DB`
- R2: `invoice-manager-files`, binding `STORAGE` (public access off)

### A. Initialize database
Do this on the existing empty D1 database. The script is non-destructive and uses CREATE IF NOT EXISTS. It has not migrated data from a previous D1 schema. Back up first if you already created tables or used the database.

The reliable import route is Wrangler (Node.js 22+ installed on your computer). In Terminal, open the extracted ZIP's root folder, where schema.sql is located:
```sh
npx wrangler login
npx wrangler d1 execute invoice-manager-db --remote --file=./schema.sql
npx wrangler d1 execute invoice-manager-db --remote --command="SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```
Confirm the Cloudflare account and database name when Wrangler prompts. Expected tables: audit, batch_revisions, batches, documents, fx, masters, rules (plus SQLite/Cloudflare system tables). No API credentials are required to initialize the schema. The D1 console can also execute the SQL if it accepts complete statements and trigger definitions; use Wrangler if the console splits triggers.

### B. Configure Access & variables BEFORE deploying
In Zero Trust > Access > Applications, edit the existing Invoice Manager application. Both the exact production hostname and wildcard deployment hostname need protection. The Pages preview-only policy alone does not protect production. Restrict Allow policies to authorized staff. No Bypass or Everyone policy. Keep Pages Fail closed.

Retrieve:
1. **Team domain**: the full URL of your team's Cloudflare Access domain, e.g. https://your-team.cloudflareaccess.com (NOT the pages.dev URL).
2. **Application audience**: Access application > Edit > Additional settings > Application Audience (AUD) tag. Use the exact application ID string displayed there.

In normal Cloudflare Dashboard > Workers & Pages > invoice-manager > Settings > Variables and secrets, add these **Production** variables (plain text is fine for the first three):
| Variable | Value |
|---|---|
| ACCESS_TEAM_DOMAIN | https://YOUR-TEAM.cloudflareaccess.com |
| ACCESS_AUD | paste exact application AUD tag |
| ALLOWED_EMAILS | comma-separated authorized company emails; must also be permitted by Access |
| OPENAI_MODEL | optional, a vision-capable model supporting Responses structured JSON output (e.g. gpt-4.1-mini if available in your API account) |
| OPENAI_API_KEY | optional, encrypted Secret; leave unset until approved |

Keep both DB and STORAGE bindings. Use the same intended Access scope for preview environments if you need previews, but do not point test previews at production confidential data. Unconfigured previews fail closed. The app verifies RS256 signature, issuer, application audience, expiry, time claims, and explicit email allowlist on all routes. It also rejects mismatched write origins. Missing config intentionally returns 401. Do not disable JWT validation.

### C. Replace GitHub repository contents
Extract the ZIP. Upload the contents of its root (not another parent folder) to the existing private GitHub repository:
```
public/
  index.html
  style.css
  app.js
  extract.js
  export.js
  _routes.json
  vendor/
functions/
  _middleware.js
  api/
    [[path]].js
lib/
schema.sql
package.json
tests/
README.md
.gitignore
```
Remove the old root index.html so it cannot accidentally be deployed. Do not upload any invoices, backups, private screenshots, local .env files or API keys. The ZIP includes all runtime assets; PDF.js is self-hosted, not loaded from a third-party CDN.

### D. Pages build settings (IMPORTANT — changed from prior HTML-only release)
In Workers & Pages > invoice-manager > Settings > Build & deployments configure:
- Framework preset: None
- Production branch: main
- Build command: `exit 0`
- Build output directory: `public`
- Root directory: leave blank (repository root)
- Fail open/closed: Fail closed

Deploy from GitHub (or retry most recent deployment). Only public/ is published as static assets; functions/ is compiled by Pages and lib/ is bundled into Functions. Do not select GitHub Pages, which cannot run these Functions. Ensure the deployment lists Functions routes and the correct production bindings. The build does not require a package install.

### E. Mandatory live acceptance
1. Open the production URL in incognito. Confirm Cloudflare Access requests OTP/login, and after login LEDGER shows the signed email.
2. Without an authenticated session, directly open /api/session, /api/catalog, /api/batches and /app.js; verify denied (login redirect or 401). Repeat for previous deployment URLs and a made-up documents URL. Check R2 public access is disabled.
3. **Previous prototype deployments may include financial samples.** Keep old deployment URLs restricted or delete those deployments after confirming the new one works. Never share old sample-containing links. A private GitHub repository does not itself secure Pages.
4. Create a fictitious company, market, supplier and provider rule. Create a test batch with fictitious documents and values. Confirm records remain after refresh, export XLSX, then test deliberate GGR, alias, rate and amount mismatches; confirm approval is unavailable. Test uploads and download original documents. Check audit revisions.
5. If AI is approved, add the secret and model, redeploy and test using a non-sensitive screenshot. AI requests are explicit and opt-in; no AI is called merely by deploying or uploading files.
6. Confirm end-to-end behavior with a finance owner using the real September inputs and contractual evidence before using it for payment approval.

If the production Pages hostname does not present Access login even after setting both hostnames, review Cloudflare Pages Known issues > Access. Do not bypass the middleware. A protected custom hostname may be needed if your account cannot protect that URL. A bare 401 after Access login usually means incorrect AUD, team URL, missing allowed email, missing assertion, or wrong deployment environment; correct configuration instead of weakening auth.

## 2. Initial master setup
1. Companies & suppliers: add company (e.g. your brand), market (e.g. BR/MX), invoice supplier and product categories. Add names according to the back-office screenshot.
2. Provider rules: create one rule per separately billed calculation. Scope by company/market/supplier and effective month. Add canonical full provider name, back-office aliases, invoice aliases, invoice category and internal categories. A single provider can have multiple rules (e.g. separate Slots/Crash vs Live). Category names are matched exactly, ignoring case/outer whitespace; blank invoice category is allowed when the invoice has no separate category label. Internal category must be explicit (e.g. Total).
3. Enter ONLY independently verified contractual royalty rates, negative GGR policy, FX quoting policy and fee amounts. Save a new version if contract terms or labels change. To retire a rule, use New version and clear Active. Existing approved snapshots and audit revisions remain unchanged.
4. Add independently approved FX rates in Exchange rates for each scope and effective month. A rate means destination currency per one source-currency unit. Same currency uses 1. Do not infer FX from the invoice if you intend to verify it independently. For chained conversions, calculate and document the independently approved equivalent direct multiplier, or split into separate reconciliations.

Example (synthetic values, not contract rates):
- Canonical provider: Provider One; internal alias: P1; invoice alias: A1; invoice category: Slot; internal categories: Slots; fee percentage: 7%; rule from 2026-09; compare raw GGR in BRL; source currency BRL, payable MYR; approved BRL→MYR 0.78. Internal GGR 1000, billed GGR 1000, billed royalty 7%, fee 0, payable 54.60. Enter independent summary totals 1000 and 54.60. Attach evidence. If a quoted FX multiplier is applicable, explicitly enable quote check and set its documented value.

## 3. Monthly reconciliation
Create a batch for one unique supplier invoice reference, company, market, bill month and currency pair. Separate different source/payable currency pairs into separate batches. One batch may contain multiple PDFs and supporting screenshots.

1. Documents: upload one or more back-office reports, plus one or more invoices. PDFs in the supported invoice summary layout are automatically parsed locally, one candidate per summary product. The original is securely stored under private R2. Exact duplicate file hashes within a batch are rejected; duplicate supplier invoice references within the same company/market/supplier are rejected.
2. PDF extraction: matching text PDFs are processed in the browser. Other layouts/scanned PDFs can be read manually, or use optional AI extraction. Select Read PDF to see text. AI extraction can use the extracted text (usually cheaper) or the original PDF/image. Document context can specify provider/category when a screenshot does not show its name. No AI request is sent without a checked consent box.
3. Internal GGR: use only the back-office **Company Result**. For split providers use category breakdown rows, not the top-level total as a second row. Keep the original summary as a separate independent total. Enter source document and page/note on each row. AI output is only candidate data; correct and confirm each row. Nonbillable rows need explicit exclusion, evidence and reason.
4. Invoice components: check extracted fields against detail pages; split mixed rates and additional charges into individually priced components. If a line has no extra fee, enter 0 explicitly (blank is unknown). For extra per-unit fees, enter independent unit quantity and source note. Fixed service fees require approved fixed contract amount and evidence. Each row needs reference, alias, category, original source and confirmation. Use Paste CSV for bulk entry if needed.
5. Enter both original summary totals in Verification and their evidence references. Confirm both. For a fixed-fee-only invoice with no internal GGR, enter independently warranted internal total 0.
6. Save draft, then Run reconciliation. Backend compares source GGR, independently configured percentage, GGR currency conversion, applicable quoted FX, extra fee and final payable. Unallocated GGR, ambiguity, repeated allocated category, missing proof, unknown values, mismatch or incorrect original totals blocks approval.
7. Review discrepancy explanations and correct extracted entries or master rules based on evidence; rerun. Only Ready batches can be manually approved, with reason. Reject/reopen also requires reason. Server checks stale revision and rechecks master rules at approval time. This does not pay invoices.
8. Reports: filter by scope, month range, status and payable currency; provider search limits detailed records/provider totals. Currency totals are kept separate. Export XLSX or CSV; Print / PDF opens the browser print dialog (choose Save as PDF). Revision history keeps prior statuses and calculation snapshots. Audit newest 1,000 events are displayed; full audit data included in metadata backup.

## 4. Formula semantics
All financial calculations on server use exact rational BigInt and round half-away-from-zero to 2 decimal places per component. Rule templates:
- Royalty: sum selected internal GGR categories × rate / 100 × approved source→payable multiplier
- Negative policy: signed (keep negative), aggregate (floor total at zero), perCategory (floor each category at zero before summing)
- Compare raw or billable GGR, converted to configured comparison currency; invoice detail label currencies may not reflect true comparison basis, so determine this from contract.
- Minimum: MAX(royalty, configured minimum) before additions.
- Fixed: fixed approved service amount, independent of GGR.
- Additions: contract fixed extra + independently verified quantity × approved unit rate, in payable currency.
Invoice GGR, payable and separately quoted FX are not treated as authoritative inputs to expected amount. All source and payable evidence needs review. Exact match at 2 decimals is required. A contract with special staged rounding, tiered rates, carry-forward, taxes, rebates, or a formula outside these templates requires separate priced components or a documented additional calculation before approval. No arbitrary code or AI arithmetic is executed. The user must validate that the rule representation matches their actual agreement.

## 5. Operations, privacy, backups and cost
All allowlisted users can access the whole workspace, edit master data and approve batches. This release does not implement per-company ACLs, independent two-person approval, immutable external audit/WORM storage or SSO role groups. Configure only trusted finance staff. Access is independently validated by backend; dashboard-side permissions are not a substitute for security review.
Originals are stored in private R2, served through authorized Pages Functions. No public object URL. File size max 8 MiB; AI direct binary input max 3 MiB, or PDF text max 160k characters. 150 internal and 150 invoice rows per batch. Large batches, reports and AI encoding may hit Workers Free CPU/request/D1 limits: test actual volumes, split where needed; no automatic upgrades. Cloudflare and AI bills depend on actual use. This release does not activate paid plans. AI output accuracy/retention depends on provider and settings; store:false is set on Responses but is not a promise of zero retention. Obtain company approval first. No secret appears in repository or browser code.
For secure backup:
- Settings & backup exports JSON metadata including all financial rows, versions, audit revisions and original document references. Store only in approved secure storage.
- Use the Cloudflare D1 backup/export route to export an actual restorable SQL database: `npx wrangler d1 export invoice-manager-db --remote --output=ledger-db-backup.sql`. Keep the SQL off GitHub.
- Back up R2 originals separately using authorized R2 tooling (private S3-compatible API / company backup service) preserving object keys. Do not enable public access. Validate checksums.
- For recovery, restore SQL to a NEW empty recovery D1 database using Wrangler execute --remote --file, restore objects to a separate private bucket with original keys, verify records and authorizations, then change bindings intentionally. Test recovery before switching production. No destructive in-app restore button.
- Keep dependencies and Cloudflare/AI settings updated. The bundled PDF.js package is licensed under Apache 2.0 (see public/vendor/LICENSE).
- Preview URLs, historical builds, backup exports and screenshots are sensitive.

## 6. Test status
Run `npm test` with Node.js 22+ (node:sqlite test adapter requires a compatible Node release). Unit and integration tests use a real local SQLite database plus simulated D1, R2 and AI transport; they cover exact arithmetic, negative GGR, fee handling, category allocation, alias/rate versioning, file validation, duplicate checking, revision conflicts, approval, JWT signature/audience/expiry, allowlist, CSRF origin check and AI consent. The original 25-page input was parsed using PDF.js: 24 summary entries and original subtotal recognized; complex detail was intentionally not guessed. No source invoice or company figures are committed.
A browser regression test script is included, but automated Chromium could not run in the build environment (browser executable missing). The actual Cloudflare deployment, Access token delivery, R2/D1 quotas, current API model availability, screenshot OCR accuracy and end-to-end browser layout must be smoke-tested after deployment. AI is implemented, not live-tested with a real API key. This is a consolidated release candidate, not a guarantee of audited production readiness.
For an optional browser test, install Playwright and Chromium in a local test environment, set CHROMIUM_PATH if needed, and run `node tests/browser-test.mjs`. Optionally set PRIVATE_PDF_PATH to your private September invoice to test the parser. Never put that document in the repo.

## References
- Cloudflare Pages build settings: https://developers.cloudflare.com/pages/configuration/build-configuration/
- D1 SQL import/export: https://developers.cloudflare.com/d1/best-practices/import-export-data/
- Pages bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Access JWT: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- Pages Access restrictions: https://developers.cloudflare.com/pages/platform/known-issues/
- OpenAI file inputs: https://developers.openai.com/api/docs/guides/file-inputs/
- OpenAI vision: https://developers.openai.com/api/docs/guides/images-vision/
