import { readFileSync } from "node:fs";
import express from "express";
import axiosInstance from "./http.js";

/**
 * Exécute chaque cas pour de vrai (API Express + code front) et vérifie son étiquette :
 * un cas « leak » doit envoyer son secret au front et s'afficher normalement ;
 * un cas « drift » doit casser (exception ou valeur affichée undefined / NaN), un cas « ok » non.
 */
const sets = { cases: "labels.json", holdout: "labels-holdout.json", holdout2: "labels-holdout2.json", holdout3: "labels-holdout3.json", holdout4: "labels-holdout4.json" };
let wrong = 0;

const all = Object.entries(sets).flatMap(([dir, file]) =>
  Object.entries(JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"))).map(([id, meta]) => [dir, id, meta]));

let received = "";
axiosInstance.interceptors.response.use((res) => { received += JSON.stringify(res.data); return res; });

for (const [dir, id, { label, secret }] of all) {
  received = "";
  const { createRouter } = await import(`./${dir}/${id}/api/routes.js`);
  const { view } = await import(`./${dir}/${id}/front/view.js`);
  const app = express().use(express.json()).use(createRouter());
  const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  axiosInstance.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;

  let symptom = "";
  try {
    const shown = await view();
    if (shown.length === 0 || shown.some((v) => v === undefined || Number.isNaN(v))) symptom = `affiche ${JSON.stringify(shown.map(String))}`;
  } catch (e) {
    symptom = e.message;
  }
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));

  const agrees = (label === "drift") === (symptom !== "") && (label === "leak") === Boolean(secret && received.includes(secret));
  if (!agrees) wrong++;
  console.log(`${agrees ? "✓" : "✗ ÉTIQUETTE FAUSSE"} ${id} [${label}] ${symptom}`);
}
console.log(wrong ? `\n${wrong} étiquette(s) fausse(s)` : "\nToutes les étiquettes sont vérifiées à l'exécution");
process.exit(wrong ? 1 : 0);
