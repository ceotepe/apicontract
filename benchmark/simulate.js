import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import express from "express";
import axiosInstance from "./http.js";
import "./hooks.js";
import { checkContract, makeContract, mergeSessions, watch } from "../src/index.js";

/**
 * Casse l'API de façon automatique, une panne à la fois, sur des écrans qui marchent.
 * La vérité ne vient pas d'une étiquette : une panne est réelle si l'écran affiche autre chose ou plante.
 *   direct  : l'outil la signale comme problème probable, sans rien connaître d'avant ;
 *   contrat : « check » signale un changement sur un champ lu, à partir de l'état sain enregistré.
 */
const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const other = (k) => (/[A-Z]/.test(k) ? k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`) : `${k}_value`);
const OPS = {
  "renommé, nom proche": { on: "field", apply: (o, k) => { o[other(k)] = o[k]; delete o[k]; } },
  "renommé, autre nom": { on: "field", apply: (o, k) => { o.zzz = o[k]; delete o[k]; } },
  "supprimé": { on: "field", apply: (o, k) => { delete o[k]; } },
  "devient null": { on: "field", apply: (o, k) => { o[k] = null; }, when: (v) => v !== null },
  "nombre en texte": { on: "field", apply: (o, k) => { o[k] = String(o[k]); }, when: (v) => typeof v === "number" },
  "nombre mis en forme": { on: "field", apply: (o, k) => { o[k] = `${o[k]} F`; }, when: (v) => typeof v === "number" },
  "texte en objet": { on: "field", apply: (o, k) => { o[k] = { value: o[k] }; }, when: (v) => typeof v === "string" },
  "autre casse": { on: "field", apply: (o, k) => { o[k] = o[k] === o[k].toUpperCase() ? o[k].toLowerCase() : o[k].toUpperCase(); }, when: (v) => typeof v === "string" && /^[A-Za-z_]+$/.test(v) && (v === v.toUpperCase() || v === v.toLowerCase()) },
  "liste enveloppée": { on: "field", apply: (o, k) => { o[k] = { data: o[k] }; }, when: Array.isArray },
  "réponse enveloppée": { on: "root", apply: (body) => ({ data: body }) },
  "champ ajouté": { on: "object", apply: (o) => { o.nouveauChamp = 1; } },
};

/** Emplacements d'une réponse : { path, objects } ; une liste compte pour un seul emplacement. */
function places(body) {
  const out = new Map();
  const visit = (v, path) => {
    if (Array.isArray(v)) v.forEach((x) => visit(x, `${path}[]`));
    else if (plain(v)) {
      if (!out.has(path)) out.set(path, []);
      out.get(path).push(v);
      for (const k of Object.keys(v)) visit(v[k], `${path}.${k}`);
    }
  };
  visit(body, "");
  return out;
}

function mutantsOf(route, body) {
  const list = [];
  for (const [path, objects] of places(body)) {
    const keys = [...new Set(objects.flatMap(Object.keys))];
    for (const [op, { on, when }] of Object.entries(OPS)) {
      if (on === "object") list.push({ route, op, path });
      if (on === "field") for (const key of keys) if (objects.some((o) => key in o && (!when || when(o[key])))) list.push({ route, op, path, key });
    }
  }
  list.push({ route, op: "réponse enveloppée", path: "" });
  return list;
}

function mutate(body, { op, path, key }) {
  const copy = structuredClone(body);
  const { on, apply, when } = OPS[op];
  if (on === "root") return apply(copy);
  for (const o of places(copy).get(path) ?? []) {
    if (on === "object") apply(o);
    else if (key in o && (!when || when(o[key]))) apply(o, key);
  }
  return copy;
}

const bases = readdirSync(new URL("./screens/", import.meta.url)).map((id) => ["screens", id]);
for (const [dir, file] of [["cases", "labels.json"], ["holdout", "labels-holdout.json"], ["holdout2", "labels-holdout2.json"], ["holdout3", "labels-holdout3.json"]]) {
  for (const [id, { label }] of Object.entries(JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")))) if (label !== "drift") bases.push([dir, id]);
}

const results = [];
for (const [dir, id] of bases) {
  const { createRouter } = await import(`./${dir}/${id}/api/routes.js`);
  const { view } = await import(`./${dir}/${id}/front/view.js?instrument`);
  let mutant = null;
  let seen = new Map();
  const app = express().use(express.json()).use((req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      const route = `${req.method} ${req.path}`;
      if (res.statusCode >= 300 || body === null || typeof body !== "object") return json(body);
      seen.set(route, structuredClone(body));
      return json(mutant?.route === route ? mutate(body, mutant) : body);
    };
    next();
  }).use(createRouter());
  const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  axiosInstance.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;

  const play = async (watched) => {
    const w = watched ? watch() : null;
    w?.axios(axiosInstance);
    let shown;
    try { shown = JSON.stringify((await view()).map(String)); } catch (e) { shown = `exception ${e.message}`; w?.captureError(e); }
    w?.uninstall();
    const session = w && mergeSessions([w.snapshot()]);
    const alerts = new Set(w?.report().flatMap((c) => c.findings).filter((f) => f.level === "probable").map((f) => `${f.kind} ${f.field}`));
    return { shown, session, alerts };
  };

  const healthy = await play(true);
  const contract = makeContract(healthy.session);
  const mutants = [...seen].flatMap(([route, body]) => mutantsOf(route, body));
  for (const m of mutants) {
    mutant = m;
    const truth = await play(false);
    const now = await play(true);
    results.push({
      id, ...m, real: truth.shown !== healthy.shown, altered: now.shown !== truth.shown, shown: truth.shown,
      // Une alerte déjà présente sur l'écran sain ne compte pas.
      direct: [...now.alerts].filter((a) => !healthy.alerts.has(a)),
      contract: checkContract(contract, now.session).filter((c) => c.breaking).map((c) => `${c.kind} ${c.field}`),
    });
  }
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)} %` : "-");
const line = (name, list) => {
  const real = list.filter((r) => r.real);
  const calm = list.filter((r) => !r.real);
  const hit = (rows, f) => `${rows.filter(f).length}/${rows.length}`;
  const any = (r) => r.direct.length > 0 || r.contract.length > 0;
  console.log(`${name.padEnd(22)} ${String(list.length).padStart(5)}   ${hit(real, (r) => r.direct.length).padStart(8)} ${hit(real, (r) => r.contract.length).padStart(8)} ${hit(real, any).padStart(8)} ${pct(real.filter(any).length, real.length).padStart(6)}   ${hit(calm, (r) => r.direct.length).padStart(7)} ${hit(calm, (r) => r.contract.length).padStart(7)}`);
};
console.log(`${bases.length} écrans\n${"".padEnd(28)}   --- pannes réelles détectées ---     --- alertes sans effet ---\n${"panne".padEnd(22)} total     direct  contrat  un des 2           direct contrat`);
for (const op of Object.keys(OPS)) line(op, results.filter((r) => r.op === op));
line("TOTAL", results);
const altered = results.filter((r) => r.altered);
console.log(altered.length ? `\n${altered.length} résultat(s) modifié(s) par l'observation` : "\nL'observation ne change aucun résultat");
mkdirSync(new URL("./results/", import.meta.url), { recursive: true });
writeFileSync(new URL("./results/simulate.json", import.meta.url), JSON.stringify(results, null, 1));
process.exitCode = altered.length ? 1 : 0;
