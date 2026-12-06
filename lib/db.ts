import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { gregCatalog, syntheticCatalog } from "./catalog";
import { Product, Project } from "./types";

const root = process.env.IGS_DATA_DIR || path.join(process.env.LOCALAPPDATA || process.cwd(), "IndoorGolfSolutions");
const databasePath = path.join(root, "indoor-golf.sqlite");
let database: DatabaseSync | undefined;
export const dataRoot = root;
export function db() {
  if (database) return database;
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(root, "attachments"), { recursive: true });
  database = new DatabaseSync(databasePath);
  database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  migrate(database); seedDemo(database); seedGreg(database);
  return database;
}
function migrate(d: DatabaseSync) {
  d.exec(`CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS catalog_versions (id TEXT PRIMARY KEY, name TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, catalog_version_id TEXT NOT NULL REFERENCES catalog_versions(id), payload TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quote_revisions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), revision INTEGER NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), event_type TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL);`);
}
function seedDemo(d: DatabaseSync) {
  if (!d.prepare("SELECT id FROM catalog_versions WHERE id = ?").get("demo-v1")) {
    d.prepare("INSERT INTO catalog_versions VALUES (?, ?, ?, ?)").run("demo-v1", "Synthetic demo catalog", "Built in; safe to reset", new Date().toISOString());
    const put = d.prepare("INSERT INTO products (id,catalog_version_id,payload) VALUES (?,?,?)");
    for (const product of syntheticCatalog) put.run(product.id, "demo-v1", JSON.stringify(product));
  }
}
export function allCatalog(kind: "demo" | "greg" = "demo"): Product[] {
  const version = kind === "greg" ? "greg-v1" : "demo-v1";
  return (db().prepare("SELECT payload FROM products WHERE catalog_version_id=? AND archived=0 ORDER BY id").all(version) as unknown as { payload: string }[]).map(x => JSON.parse(x.payload));
}
export function seedGregCatalog() {
  const d = db(); seedGreg(d); return { count: gregCatalog.length, root };
}
function seedGreg(d: DatabaseSync) {
  const now = new Date().toISOString();
  d.exec("BEGIN IMMEDIATE"); try {
    if (!d.prepare("SELECT id FROM catalog_versions WHERE id=?").get("greg-v1")) d.prepare("INSERT INTO catalog_versions VALUES (?,?,?,?)").run("greg-v1", "Greg catalog V1", "AI Pricing Chart.xlsx / Quote Estimator snapshot", now);
    const put = d.prepare("INSERT OR IGNORE INTO products (id,catalog_version_id,payload) VALUES (?,?,?)");
    for (const p of gregCatalog) put.run(p.id, "greg-v1", JSON.stringify(p));
    d.exec("COMMIT");
    const handoff = path.join(root, "private-catalog", "greg-catalog-v1.json");
    if (!fs.existsSync(handoff)) { fs.mkdirSync(path.dirname(handoff), { recursive: true }); fs.writeFileSync(handoff, JSON.stringify({ version: "greg-v1", exportedAt: now, products: gregCatalog }, null, 2), { mode: 0o600 }); }
  } catch (e) { d.exec("ROLLBACK"); throw e; }
}
export function listProjects(): Project[] { return (db().prepare("SELECT payload FROM projects ORDER BY updated_at DESC").all() as unknown as { payload: string }[]).map(x => JSON.parse(x.payload)); }
export function getProject(id: string): Project | undefined { const r = db().prepare("SELECT payload FROM projects WHERE id=?").get(id) as { payload: string } | undefined; return r && JSON.parse(r.payload); }
export function deleteProject(id: string) {
  const d = db();
  if (!getProject(id)) return false;
  d.exec("BEGIN IMMEDIATE");
  try {
    d.prepare("DELETE FROM events WHERE project_id=?").run(id);
    d.prepare("DELETE FROM quote_revisions WHERE project_id=?").run(id);
    d.prepare("DELETE FROM projects WHERE id=?").run(id);
    d.exec("COMMIT");
    return true;
  } catch (e) { d.exec("ROLLBACK"); throw e; }
}
export function saveProject(project: Project, expectedRevision?: number) {
  const d = db(); const existing = getProject(project.id); if (expectedRevision !== undefined && existing && existing.revision !== expectedRevision) throw new Error("This project changed in another tab. Refresh before saving.");
  const next = { ...project, revision: (existing?.revision || 0) + 1, updatedAt: new Date().toISOString() };
  d.exec("BEGIN IMMEDIATE"); try { d.prepare("INSERT INTO projects (id,revision,payload,created_at,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at").run(next.id,next.revision,JSON.stringify(next),existing?.createdAt || next.createdAt,next.updatedAt); d.prepare("INSERT INTO events VALUES (?,?,?,?,?)").run(`${next.id}-${next.revision}`,next.id,"project_saved",JSON.stringify({ revision: next.revision }),next.updatedAt); d.exec("COMMIT"); return next; } catch (e) { d.exec("ROLLBACK"); throw e; }
}
export function saveQuote(projectId: string, payload: unknown) { const d = db(); const createdAt = new Date().toISOString(); const revision = (d.prepare("SELECT COUNT(*) as count FROM quote_revisions WHERE project_id=?").get(projectId) as { count: number }).count + 1; const id = `${projectId}-q${revision}`; d.prepare("INSERT INTO quote_revisions VALUES (?,?,?,?,?)").run(id, projectId, revision, JSON.stringify(payload), createdAt); return { id, revision, createdAt }; }
export function catalogVersions() { return db().prepare("SELECT * FROM catalog_versions ORDER BY created_at DESC").all(); }
