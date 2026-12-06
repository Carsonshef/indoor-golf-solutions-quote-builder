import fs from "node:fs";
import path from "node:path";
import { allCatalog, dataRoot } from "../lib/db";
const file=path.join(dataRoot,"catalog-template.csv"); const headers=["sku","category","sourceName","displayName","priceCents","priceType","unit","formula","notes","state"]; const esc=(x:unknown)=>`"${String(x??"").replaceAll('"','""')}"`; fs.writeFileSync(file,[headers.join(","),...allCatalog("greg").map(p=>headers.map(h=>esc(p[h as keyof typeof p])).join(","))].join("\n")); console.log(file);
