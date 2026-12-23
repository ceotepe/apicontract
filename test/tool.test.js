import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import axios from "axios";
import { similar } from "../src/analyze.js";
import { analyze, checkContract, instrument, makeContract, mergeSessions, watch } from "../src/index.js";
import { languages } from "../src/messages.js";
import { toHtml, toText } from "../src/report.js";

const fake = (...bodies) => axios.create({ adapter: async (config) => ({ data: bodies.shift(), status: 200, statusText: "OK", headers: {}, config }) });
const session = async (url, ...bodies) => {
  const http = fake(...bodies);
  const w = watch();
  w.axios(http);
  const seen = [];
  for (const _ of [...bodies]) seen.push((await http.get(url)).data);
  w.uninstall();
  return { w, seen };
};
const run = (code, scope = {}) => new Function(...Object.keys(scope), instrument(`${code}`)?.code ?? code)(...Object.values(scope));

test("le code instrumenté calcule la même chose, avec ou sans observateur", () => {
  const samples = [
    ["var r = (a + b) * c - d / 2 % 3; return r;", { a: 1, b: 2, c: 3, d: 8 }, 8],
    ["return x?.y?.z ?? 'non';", { x: null }, "non"],
    ["var {p = 5, q} = o; return p + q;", { o: { q: 1 } }, 6],
    ["return o.f?.() + o?.g();", { o: { v: 2, f() { return this.v; }, g() { return this.v; } } }, 4],
    ["try { null.x } catch { return 'ok' }", {}, "ok"],
    ["try { null.x } catch ({ name }) { return name }", {}, "TypeError"],
    ["return l.filter((x) => x.a?.b).length + l.findIndex(({ c }) => c) + l.some((x) => ({ v: x }).v);", { l: [{ a: { b: 1 } }, { c: 1 }] }, 3],
    ["return 10n * 3n - 1n;", {}, 29n],
    ["return typeof inconnu === 'undefined';", {}, true],
    ["var o = { a: { b: 1 } }; return delete o.a?.b && !o.a.b;", {}, true],
    ["return (/* - */ d2 /* - */ - d1);", { d1: new Date(5), d2: new Date(9) }, 4],
  ];
  // Un return hors fonction n'est pas un module : on enveloppe.
  const evaluate = ([code, scope]) => run(`var out = (function () { ${code} }).call(null); __result(out);`, { ...scope, __result: (v) => { evaluate.value = v; } });
  for (const active of [false, true]) {
    const w = active ? watch() : null;
    for (const s of samples) { evaluate(s); assert.deepEqual(evaluate.value, s[2], s[0]); }
    w?.uninstall();
  }
});

test("une instance axios créée avant ou après l'observateur est branchée", async () => {
  delete globalThis.__apc;
  run("var x = a * 2;", { a: 1 }); // un module instrumenté chargé avant l'observateur prépare la file d'attente
  const { code } = instrument(`import axios from "axios";\nexport const http = axios.create({});`);
  assert.match(code, /__apc\.a\(axios\.create\(\{\}\)\)/);
  const early = fake({ a: 1 });
  globalThis.__apc.a(early);
  const w = watch();
  void (await early.get("/api/x")).data.b;
  assert.equal(w.report()[0].findings[0].field, "b");
  w.uninstall();
});

test("fetch est observé quand on le demande", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ user: { full_name: "Ama" } }));
  const w = watch({ fetch: true });
  const data = await (await fetch("/api/me")).json();
  void data.user.fullName;
  assert.equal(w.report()[0].level, "probable");
  w.uninstall();
  globalThis.fetch = original;
});

test("noms semblables", () => {
  for (const [a, b] of [["fullName", "full_name"], ["entries", "entrie"], ["orders", "order_list"], ["qty", "quantity"], ["agency", "agencyId"]]) assert.ok(similar(a, b), `${a} ${b}`);
  for (const [a, b] of [["photo", "avatar"], ["error", "user"], ["id", "paid"], ["description", "updatedAt"], ["promo", "name"]]) assert.ok(!similar(a, b), `${a} ${b}`);
});

test("les alertes d'un même fichier et d'une même route forment une seule cause, et peuvent être ignorées", async () => {
  const { w, seen } = await session("/api/stat", { week: { credit: 1 }, year: { credit: 1 } });
  void [seen[0].week.outflows, seen[0].year.outflows, seen[0].week.entries];
  const causes = analyze(mergeSessions([w.snapshot()]));
  assert.equal(causes.length, 1);
  assert.equal(causes[0].findings.length, 3);
  assert.equal(analyze(mergeSessions([w.snapshot()]), { ignore: ["GET /api/stat"] }).length, 0);
});

test("contrat : champ disparu, type changé, null possible ; liste vide et route non visitée non jugées", async () => {
  const base = await session("/api/p", { items: [{ id: 1, price: 10, name: "Riz", note: "x" }] });
  void [base.seen[0].items[0].price, base.seen[0].items[0].name];
  const contract = makeContract(mergeSessions([base.w.snapshot()]));
  const diff = async (body, url = "/api/p") => checkContract(contract, mergeSessions([(await session(url, body)).w.snapshot()])).map((c) => `${c.kind} ${c.field} ${c.breaking}`);
  assert.deepEqual(await diff({ items: [{ id: 1, price: "10", name: null }] }), ["now-nullable items[].name true", "type-changed items[].price true", "field-removed items[].note false"]);
  assert.deepEqual(await diff({ items: [] }), []);
  assert.deepEqual(await diff({ items: [{ id: 2, price: 5, name: "Maïs", note: "y", extra: 1 }] }), []);
  assert.deepEqual(await diff({ autre: 1 }, "/api/autre"), []);
});

test("aucune valeur reçue n'est enregistrée", async () => {
  const { w, seen } = await session("/api/me", { user: { email: "secret@example.com", solde: 987654, code: "ZZ-TOP" } });
  void [seen[0].user.email, seen[0].user.solde, seen[0].user.absent];
  assert.doesNotMatch(JSON.stringify(w.snapshot()), /secret|987654|ZZ-TOP/);
});

test("le rapport HTML échappe les noms venus de l'API", () => {
  const causes = [{ level: "probable", route: "GET /<script>", file: "", findings: [{ kind: "missing-field", field: "<img src=x>", reasons: ["r"], where: "" }] }];
  const html = toHtml({ causes, changes: null, routes: [] });
  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(toText({ causes, changes: null, routes: [] }), /Probable problems: 1/);
  assert.match(toText({ causes, changes: null, routes: [] }, { lang: "fr" }), /Problèmes probables : 1/);
});

const bin = fileURLToPath(new URL("../bin/apicontract.js", import.meta.url));
const data = fileURLToPath(new URL("../reports/__test__/", import.meta.url));
const here = fileURLToPath(new URL("..", import.meta.url));
const cli = (...args) => spawnSync(process.execPath, [bin, ...args, "--name", "__test__"], { encoding: "utf8" });
after(() => rmSync(data, { recursive: true, force: true }));

test("commande : save puis check, codes de sortie, API distante refusée", async () => {
  mkdirSync(data, { recursive: true });
  const write = async (body) => { const { w, seen } = await session("/api/p", body); void seen[0].price; writeFileSync(`${data}session.json`, JSON.stringify(w.snapshot())); };
  assert.equal(cli("check", here).status, 2);
  await write({ price: 10 });
  assert.equal(cli("save", here).status, 0);
  assert.equal(cli("check", here).status, 0);
  await write({ price: "10" });
  const r = cli("check", here);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Type changed/);
  assert.match(cli("check", here, "--lang", "fr").stdout, /Type changé/);
  assert.equal(cli("check", here, "--lang", "xx").status, 2);
  assert.equal(cli("watch", here, "--api", "https://api.example.com").status, 2);
});

test("messages : l'anglais et le français ont les mêmes clés, de même forme", () => {
  const shape = (l) => Object.entries(l).map(([k, v]) => `${k} ${typeof v === "function" ? v.length : typeof v}`).sort();
  assert.deepEqual(shape(languages.fr), shape(languages.en));
});
