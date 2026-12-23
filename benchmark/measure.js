import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import express from "express";
import axiosInstance from "./http.js";
import "./hooks.js";
import { watch, watchExpress } from "../src/index.js";

/**
 * Mesure l'outil. Un cas est « signalé » s'il a au moins un problème probable ; « à vérifier » est compté à part.
 * L'exception qui sort de view() est donnée à captureError, comme le ferait le navigateur.
 */
const sets = { cases: "labels.json", holdout: "labels-holdout.json", holdout2: "labels-holdout2.json", holdout3: "labels-holdout3.json", holdout4: "labels-holdout4.json" };
const all = {};
let changed = 0;

async function play(dir, id, watched) {
  const { createRouter } = await import(`./${dir}/${id}/api/routes.js`);
  const { view } = await import(`./${dir}/${id}/front/view.js${watched ? "?instrument" : ""}`);
  const api = watchExpress();
  const app = express().use(express.json());
  if (watched) app.use(api.middleware);
  app.use(createRouter());
  const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  axiosInstance.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
  const front = watched ? watch() : null;
  front?.axios(axiosInstance);
  let result;
  try { result = JSON.stringify((await view()).map(String)); } catch (e) { result = `exception: ${e.message}`; front?.captureError(e); }
  await new Promise((r) => setTimeout(r, 5));
  front?.uninstall();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  return { result, causes: [...(front?.report() ?? []), ...api.report()] };
}

for (const [dir, file] of Object.entries(sets)) {
  const labels = JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  let tp = 0, fp = 0, fn = 0, tn = 0;
  console.log(`\n== ${dir}`);
  for (const [id, { label }] of Object.entries(labels)) {
    const plain = await play(dir, id, false);
    const { result, causes } = await play(dir, id, true);
    if (plain.result !== result) { changed++; console.log(`  COMPORTEMENT MODIFIÉ ${id} : ${plain.result} → ${result}`); }
    all[id] = causes;
    const truth = label !== "ok";
    // Une fuite doit être signalée comme donnée sensible, un écart autrement.
    const flagged = causes.some((c) => c.findings.some((f) => f.level === "probable" && (label === "ok" || (label === "leak") === (f.kind === "donnee-sensible"))));
    const verdict = flagged && truth ? (tp++, "trouvé       ") : flagged ? (fp++, "FAUX POSITIF ") : truth ? (fn++, causes.length ? "À VÉRIFIER   " : "RATÉ         ") : (tn++, causes.length ? "ok (à vérif.)" : "ok           ");
    console.log(`  ${verdict} ${id}  ${causes.flatMap((c) => c.findings.map((f) => `${f.kind} ${f.field || f.route}`)).join(" ; ")}`);
  }
  console.log(`VP ${tp} · FP ${fp} · FN ${fn} · VN ${tn}  →  précision ${(tp / (tp + fp)).toFixed(2)} · rappel ${(tp / (tp + fn)).toFixed(2)}`);
}
console.log(changed ? `\n${changed} cas modifié(s) par l'observation` : "\nL'observation ne change le résultat d'aucun cas");
mkdirSync(new URL("./results/", import.meta.url), { recursive: true });
writeFileSync(new URL("./results/prototype.json", import.meta.url), JSON.stringify(all, null, 2));
process.exitCode = changed ? 1 : 0;
