import { db } from "../lib/db";
const d = db(); d.exec("BEGIN IMMEDIATE; DELETE FROM events; DELETE FROM quote_revisions; DELETE FROM projects; COMMIT;"); console.log("Demo projects removed; catalogs retained.");
