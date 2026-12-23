import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Passe les 20 cas dans tieline et Trace MCP, installés à part (rien dans ce projet) :
 *   TOOLS_DIR=/dossier/avec/node_modules npm run tools
 * Trace MCP est appelé par la fonction derrière son outil `compare`, sur les cas tels quels (.js)
 * puis sur une copie renommée en .ts, car il analyse d'abord du TypeScript.
 */
const dirs = (process.env.TOOLS_DIR ?? "").split(":").filter(Boolean);
const here = dirname(fileURLToPath(import.meta.url));
const labels = JSON.parse(readFileSync(join(here, "labels.json"), "utf8"));
const results = join(here, "results");
mkdirSync(results, { recursive: true });

function locate(pkg) {
  for (const d of dirs) {
    const p = join(d, "node_modules", pkg);
    try { readFileSync(join(p, "package.json")); return p; } catch { /* suivant */ }
  }
  console.error(`${pkg} introuvable dans TOOLS_DIR`);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "apicontract-"));
const tielineBin = join(locate("@nugehs/tieline"), "bin/tieline.mjs");
const traceDist = join(locate("mnehmos.trace.mcp"), "dist");
const load = (f) => import(pathToFileURL(join(traceDist, f)).href);
const { bootstrapLanguageParsers } = await load("languages/bootstrap.js");
const { compareDirectories } = await load("compare/index.js");
await bootstrapLanguageParsers();

function tieline(id) {
  const root = join(here, "cases", id);
  const config = join(work, `${id}.json`);
  writeFileSync(config, JSON.stringify({
    client: { adapter: "axios-fetch", repo: root, roots: ["front"] },
    server: { adapter: "express", repo: root, roots: ["api"] },
    failOn: ["drift"],
  }));
  const r = spawnSync(process.execPath, [tielineBin, "check", "--json", "--config", config], { encoding: "utf8" });
  if (r.status !== 0 && r.status !== 1) { console.error(id, r.stdout, r.stderr); process.exit(1); }
  const out = JSON.parse(r.stdout);
  return { flagged: r.status === 1, out };
}

async function trace(id, ts) {
  const root = join(work, `${id}-${ts}`);
  cpSync(join(here, "cases", id), root, { recursive: true });
  if (ts) for (const f of ["api/routes", "front/view"]) renameSync(join(root, f + ".js"), join(root, f + ".ts"));
  const out = await compareDirectories(join(root, "api"), join(root, "front"));
  return { flagged: out.summary.mismatchCount > 0, out: out.summary, mismatches: out.mismatches };
}

const tools = {
  "tieline 0.1.4": async (id) => tieline(id),
  "Trace MCP 1.0.0 (.js)": (id) => trace(id, false),
  "Trace MCP 1.0.0 (copie .ts)": (id) => trace(id, true),
};

const all = {};
for (const [name, run] of Object.entries(tools)) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  const lines = [];
  all[name] = {};
  for (const [id, { label }] of Object.entries(labels)) {
    const r = (all[name][id] = await run(id));
    const truth = label === "drift";
    if (r.flagged && truth) { tp++; lines.push(`trouvé        ${id}`); }
    else if (r.flagged) { fp++; lines.push(`FAUX POSITIF  ${id}`); }
    else if (truth) { fn++; lines.push(`RATÉ          ${id}`); }
    else tn++;
  }
  const p = tp + fp ? (tp / (tp + fp)).toFixed(2) : "n/a";
  console.log(`\n== ${name}\nVP ${tp} · FP ${fp} · FN ${fn} · VN ${tn}  →  précision ${p} · rappel ${(tp / (tp + fn)).toFixed(2)}`);
  lines.forEach((l) => console.log("  " + l));
}

// Témoin dans le domaine réel de Trace MCP (outil MCP + callTool) : il doit signaler charClass.
// Sinon c'est notre branchement qui est faux. (L'exemple characterClass de son README, lui, n'est pas détecté.)
const w = join(work, "temoin");
mkdirSync(join(w, "api"), { recursive: true });
mkdirSync(join(w, "front"), { recursive: true });
writeFileSync(join(w, "api/s.ts"), `import { z } from "zod";\nserver.tool("get_character", "d", { class: z.string() }, async (a) => ({ content: [] }));\n`);
writeFileSync(join(w, "front/c.ts"), `async function f(client: any) {\n  const result = await client.callTool("get_character", { class: "x" });\n  return result.charClass;\n}\n`);
const control = await compareDirectories(join(w, "api"), join(w, "front"));
console.log("\nTémoin Trace MCP :", JSON.stringify(control.summary), control.mismatches.map((m) => m.description));
if (control.summary.mismatchCount === 0) { console.error("Témoin non détecté : résultats Trace MCP non valides"); process.exitCode = 1; }

writeFileSync(join(results, "tools.json"), JSON.stringify(all, null, 2));
rmSync(work, { recursive: true, force: true });
