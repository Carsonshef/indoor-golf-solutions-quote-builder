# Indoor Golf Solutions Simulator Quote Builder

Local-first, single-operator simulator intake, feasibility, pricing and proposal workspace for Greg. It never sends email, publishes a site, or uses an AI key by default.

## First use

1. Install Node 22+, then run `npm ci` and `npm run dev` in this folder.
2. Open the printed localhost URL. The app creates `%LOCALAPPDATA%\IndoorGolfSolutions\indoor-golf.sqlite` and loads both a synthetic demo catalog and the private Greg price catalog from the supplied Quote Estimator snapshot.
3. Create a project, complete the Room & players / Preferences fields, then use **Review fit & ranked setups**.
4. Select a non-excluded configuration, enter an approval note for any preliminary estimate, choose the preview option, then download the PDF, email draft, or internal CSV order sheet.
5. Change **Sent** and **Accepted** only after the matching manual action. After acceptance, use **Install brief** to preserve field-verification items.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development server (localhost). |
| `npm run build && npm start` | Production smoke run. |
| `npm run db:migrate` | Create/upgrade local SQLite tables. |
| `npm run catalog:seed` | Idempotently load Greg's private workbook snapshot and create the handoff file. |
| `npm run catalog:export` | Create a CSV template/export. |
| `npm run demo:reset` | Remove local project/quote demo records, retaining catalogs. |
| `npm run backup` | Copy SQLite, attachments and private catalog together into a timestamped backup. |
| `npm test` | Domain-rule fixtures. |

The catalog handoff file is `%LOCALAPPDATA%\IndoorGolfSolutions\private-catalog\greg-catalog-v1.json`. Copy it only through a private channel to another operator machine, then run the import/seed command there. It includes catalog data only—no customer records or attachments.

## Important assumptions deliberately shown in the app

- The Quote Estimator snapshot is preserved as source names and rows. Formula/range/TBD pricing stays pending; it is not silently converted to a fixed amount.
- BenQ LK936ST retains the source discrepancy: its name says 5000 lumen while the source cell says 5100.
- 108, 114 and 180 inch boundaries use the inclusive screening interpretation. Unknown room depth, clear height, swing clearance, obstruction, throw or manufacturer specification never becomes a verified fit.
- Software compatibility, subscriptions, freight, tax, curtain pricing and model-specific mounting requirements require Greg/manufacturer evidence before a confirmed proposal.
- The built-in room preview is an optional local concept. No customer image is sent externally. An optional server-side image-edit adapter should be enabled only after consent and an API key are configured.

## Data safety

The application uses SQLite foreign keys, transactions and revision checks. Pricing/recommendation is server-side. Local data, private catalog handoffs, attachments, databases and keys are ignored by Git. Every export is derived from the current saved revision; it does not imply delivery or acceptance.
