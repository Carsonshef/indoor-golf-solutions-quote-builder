import fs from "node:fs";
import path from "node:path";
import { gregCatalog } from "../lib/catalog";
import { dataRoot, seedGregCatalog } from "../lib/db";
const result = seedGregCatalog();
const file = path.join(dataRoot, "private-catalog", "greg-catalog-v1.json"); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ version: "greg-v1", exportedAt: new Date().toISOString(), products: gregCatalog }, null, 2), { mode: 0o600 });
console.log(`Seeded ${result.count} private catalog items. Handoff file: ${file}`);
