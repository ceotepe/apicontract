/**
 * Pannes simulées sur une vraie application, à lancer dans une page servie par « apicontract watch » :
 *   const m = await import("/@fs/<dossier>/benchmark/browser-faults.js"); m.run(["/ecran/1", "/ecran/2"]);
 * Chaque panne tourne dans une page neuve (iframe) : un écran planté ne fausse pas les suivants.
 * La réponse est modifiée dans le navigateur, au niveau de XMLHttpRequest : l'API n'est pas touchée,
 * toute écriture est bloquée et les pannes n'entrent pas dans le rapport. La panne est réelle si le texte affiché change.
 */
import { analyze, mergeSessions } from "../src/analyze.js";
import { checkContract, makeContract } from "../src/contract.js";

const KEY = "apicontract-pannes";
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const OPS = {
  "renommé": (o, k) => { o[`${k}_value`] = o[k]; delete o[k]; },
  "supprimé": (o, k) => { delete o[k]; },
  "devient null": (o, k) => { o[k] = null; },
  "devient objet": (o, k) => { o[k] = { value: o[k] }; },
};

let record = false; // vrai : le parcours sans panne alimente le rapport de « watch »
export const state = { done: false, results: [], unusable: [], blocked: [] };

function alter(fault, text) {
  let body;
  try { body = JSON.parse(text); } catch { return text; }
  const parts = fault.field.replace(/\[\]/g, "").split(".");
  const visit = (o, i) => {
    if (o === null || typeof o !== "object") return;
    if (Array.isArray(o)) { o.forEach((x) => visit(x, i)); return; }
    if (!(parts[i] in o)) return;
    if (i < parts.length - 1) visit(o[parts[i]], i + 1);
    else { fault.touched++; OPS[fault.op](o, parts[i]); }
  };
  visit(body, 0);
  return JSON.stringify(body);
}

/** Installé dans la page neuve avant le chargement de l'application. */
function prepare(win, fault) {
  const proto = win.XMLHttpRequest.prototype;
  for (const name of ["responseText", "response"]) {
    const { get } = Object.getOwnPropertyDescriptor(proto, name);
    Object.defineProperty(proto, name, {
      configurable: true,
      get() {
        const value = get.call(this);
        const hit = fault && typeof value === "string" && this.readyState === 4 && this.responseURL && new URL(this.responseURL).pathname === fault.path;
        return hit ? alter(fault, value) : value;
      },
    });
  }
  const { open } = proto;
  proto.open = function guardedOpen(method, url, ...rest) {
    if (/^(get|head|options)$/i.test(method) || (record && String(url).includes("__apicontract"))) return open.call(this, method, url, ...rest);
    if (!String(url).includes("__apicontract")) state.blocked.push(`${method} ${String(url).split("?")[0]}`);
    return open.call(this, "GET", "/ecriture-bloquee.json", ...rest);
  };
}

async function visit(screen, fault = null, max = 15000) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;left:0;top:0;width:1400px;height:1000px;opacity:0;pointer-events:none;z-index:-1";
  frame.src = screen;
  document.body.append(frame);
  while (!frame.contentWindow || frame.contentWindow.location.href === "about:blank") await sleep(1);
  const win = frame.contentWindow;
  prepare(win, fault);
  const start = Date.now();
  const text = () => (win.document.querySelector("main") ?? win.document.body)?.innerText ?? "";
  let last = null;
  let since = Date.now();
  // Prêt quand le texte et le nombre de routes ne bougent plus depuis 1,5 s.
  while (Date.now() - start < max) {
    const sign = `${text()}|${Object.keys(win.__apicontract?.snapshot().routes ?? {}).length}`;
    if (sign !== last) { last = sign; since = Date.now(); }
    if (win.__apicontract && text().length > 40 && Date.now() - since > 1500) break;
    await sleep(100);
  }
  const session = mergeSessions([JSON.parse(JSON.stringify(win.__apicontract?.snapshot() ?? {}))]);
  const shown = text();
  frame.remove();
  return { session, text: shown, alerts: analyze(session).flatMap((c) => c.findings).filter((f) => f.level === "probable").map((f) => `${f.route} ${f.kind} ${f.field}`) };
}

export async function run(screens, { parallel = 4, perRoute = 4, only = /^GET \/api\//, skip = /auth|license|control|cash-session|audit-log/ } = {}) {
  const jobs = [];
  let turn = 0;
  const pool = async (tasks) => {
    const queue = [...tasks];
    await Promise.all(Array.from({ length: parallel }, async () => { while (queue.length) await queue.shift()(); }));
  };
  await pool(screens.map((screen) => async () => {
    const healthy = await visit(screen);
    const again = await visit(screen);
    // Un écran dont le texte change tout seul ne permet pas de savoir si une panne se voit.
    if (healthy.text !== again.text) { state.unusable.push(screen); return; }
    const contract = makeContract(healthy.session);
    const noise = checkContract(contract, again.session).filter((c) => c.breaking).length;
    for (const [route, { shape, read }] of Object.entries(healthy.session.routes)) {
      if (!only.test(route) || skip.test(route) || route.includes(":id")) continue;
      const fields = read.filter((p) => p && !p.endsWith("[]") && !p.includes("{}") && shape[p]?.types.some((t) => t !== "null"));
      const step = Math.max(1, Math.floor(fields.length / perRoute));
      for (const field of fields.filter((_, i) => i % step === 0).slice(0, perRoute)) {
        jobs.push({ screen, route, field, op: Object.keys(OPS)[turn++ % 4], healthy, contract, noise });
      }
    }
  }));
  state.planned = jobs.length;
  await pool(jobs.map((job) => async () => {
    const fault = { path: job.route.slice(4), field: job.field, op: job.op, touched: 0 };
    const now = await visit(job.screen, fault);
    state.results.push({
      screen: job.screen, route: job.route, field: job.field, op: job.op, noise: job.noise,
      applied: fault.touched > 0, changed: now.text !== job.healthy.text,
      direct: now.alerts.filter((a) => !job.healthy.alerts.includes(a)),
      contract: checkContract(job.contract, now.session).filter((c) => c.breaking && c.route === job.route).map((c) => `${c.kind} ${c.field}`),
    });
    sessionStorage.setItem(KEY, JSON.stringify(state));
  }));
  state.done = true;
  sessionStorage.setItem(KEY, JSON.stringify(state));
}

/** Parcours sans panne, toujours sans écriture : les alertes de l'application telle qu'elle est. */
export async function tour(screens, { parallel = 4, save = false } = {}) {
  record = save;
  const queue = [...screens];
  const sessions = [];
  state.empty = [];
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (queue.length) {
      const screen = queue.shift();
      const { session, text } = await visit(screen, null, 9000);
      sessions.push(session);
      if (text.length < 40 || /Unauthorized access|Accès non autorisé/.test(text)) state.empty.push(screen);
      state.visited = sessions.length;
    }
  }));
  const session = mergeSessions(sessions);
  state.routes = Object.keys(session.routes).length;
  state.causes = analyze(session).map((c) => ({ level: c.level, findings: c.findings.map((f) => `${f.level} | ${f.route} | ${f.kind} | ${f.field} | ${f.at ?? f.where ?? f.file ?? ""}`) }));
  state.done = true;
}
