import fs from "node:fs";
import path from "node:path";
import { dataRoot, db } from "../lib/db";
db().exec("PRAGMA wal_checkpoint(FULL)"); const target = path.join(dataRoot, "backups", new Date().toISOString().replace(/[:.]/g,"-")); fs.mkdirSync(target,{recursive:true});
for (const name of ["indoor-golf.sqlite", "attachments", "private-catalog"]) { const from=path.join(dataRoot,name); if (fs.existsSync(from)) fs.cpSync(from,path.join(target,name),{recursive:true}); }
console.log(`Backup created: ${target}`);
