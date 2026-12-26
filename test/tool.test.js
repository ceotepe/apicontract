import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import axios from "axios";
import { similar } from "../src/analyze.js";
import { analyze, checkContract, instrument, makeContract, mergeSessions, watch } from "../src/index.js";
import { languages } from "../src/messages.js";
import { relay } from "../src/proxy.js";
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

test("relais : reprend les règles du front, avec l'adresse habituelle dans Origin et Host", () => {
  const seen = (rule, start) => {
    const headers = { ...start };
    const events = {};
    rule.configure({ on: (name, fn) => { events[name] = fn; } }, {});
    events.proxyReq({ getHeader: (k) => headers[k], setHeader: (k, v) => { headers[k] = v; } });
    return headers;
  };
  const own = { "/api": { target: "http://localhost:4000", changeOrigin: false }, "/auth": "http://localhost:4000", "/files": { target: "http://localhost:9000" }, "/cdn": "https://cdn.example.com", "/ws": { target: "ws://127.0.0.1:4000", ws: true } };
  const r = relay({ port: 5180, proxy: own }, {});
  assert.equal(r.api, "http://localhost:4000");
  assert.deepEqual(Object.entries(r.proxy).map(([k, v]) => `${k} ${v.target}`), ["/api http://localhost:4000", "/auth http://localhost:4000", "/files http://localhost:9000", "/ws http://localhost:4000"]);
  assert.deepEqual(r.skipped, ["/cdn"]);
  assert.deepEqual(seen(r.proxy["/api"], { origin: "http://localhost:3031", host: "localhost:3031" }), { origin: "http://localhost:5180", host: "localhost:5180" });
  assert.deepEqual(seen(r.proxy["/auth"], { host: "localhost:4000" }), { host: "localhost:4000" });

  assert.equal(r.proxy["/ws"].ws, true);

  const moved = relay({ port: 5180, proxy: own }, { api: "http://localhost:8801" });
  assert.deepEqual([moved.proxy["/api"].target, moved.proxy["/files"].target], ["http://localhost:8801", "http://localhost:9000"]);

  const direct = relay({ port: 3030 }, { api: "http://localhost:8800" }); // front sans relais : il appelle l'API directement
  assert.deepEqual(Object.keys(direct.proxy), ["/api", "/socket.io", "/uploads", "/public"]);
  assert.equal(seen(direct.proxy["/api"], { origin: "http://localhost:3031", host: "localhost:8800" }).origin, "http://localhost:3030");
  assert.deepEqual(relay({ proxy: { "/api": "https://prod.example.com" } }, {}).proxy["/api"].target, "http://localhost:3000");
});

test("fetch lu par text() puis JSON.parse, et par clone()", async () => {
  const [original, parse] = [globalThis.fetch, JSON.parse];
  globalThis.fetch = async () => new Response(JSON.stringify({ user: { full_name: "Ama" } }));
  const w = watch({ fetch: true });
  const data = JSON.parse(await (await fetch("/api/me", { method: "POST" })).text());
  void data.user.fullName;
  assert.equal(w.report()[0].findings[0].field, "user.fullName");
  const copy = await (await fetch("/api/copy")).clone().json();
  void copy.user.phone;
  assert.ok(w.report().some((c) => c.findings.some((f) => f.field === "user.phone")));
  const other = JSON.parse('{"a":1}'); // texte sans rapport avec une réponse
  void other.b;
  assert.equal(w.report().flatMap((c) => c.findings).length, 2);
  w.uninstall();
  globalThis.fetch = original;
  assert.equal(JSON.parse, parse);
});

test("champs nommés comme des membres d'Object : toString, constructor", () => {
  const code = "export function show(row) { return row.toString() + row.constructor.name + row.valueOf(); }";
  assert.doesNotThrow(() => instrument(code, { file: "/a.js" }));
  const session = (body) => {
    const w = watch();
    const app = { interceptors: { response: { use: (ok) => { app.ok = ok; return 0; }, eject() {} } } };
    w.axios(app);
    void app.ok({ data: body, status: 200, config: { method: "get", url: "/races" } }).data.constructor;
    w.uninstall();
    return mergeSessions([JSON.parse(JSON.stringify(w.snapshot()))]);
  };
  const before = makeContract(session({ constructor: "Ferrari", year: 2026 }));
  assert.deepEqual(before.routes["GET /races"].constructor, { types: ["string"], always: true, read: true });
  assert.deepEqual(checkContract(before, session({ year: 2026 })).map((c) => `${c.kind} ${c.field}`), ["field-removed constructor"]);
});

test("XMLHttpRequest : texte puis JSON.parse, ou réponse json ; axios n'est pas compté deux fois", () => {
  class Fake {
    open() { this.readyState = 4; this.status = 200; }
    get responseText() { return '{"user":{"full_name":"Ama"}}'; }
    get response() { return this.responseType === "json" ? { user: { full_name: "Ama" } } : this.responseText; }
  }
  const before = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = Fake;
  const w = watch({ fetch: true });
  const get = (url, type) => { const x = new Fake(); x.responseType = type; x.open("GET", url); return x; };
  void JSON.parse(get("/api/text").responseText).user.fullName;
  void JSON.parse(get("/api/body").response).user.fullName;
  const json = get("/api/json", "json");
  void json.response.user.fullName;
  assert.equal(json.response, json.response);
  function dispatchXhrRequest() { return get("/api/axios"); }
  void JSON.parse(dispatchXhrRequest().responseText).user.fullName;
  assert.deepEqual(w.report().map((c) => c.route).sort(), ["GET /api/body", "GET /api/json", "GET /api/text"]);
  w.uninstall();
  assert.equal(JSON.parse(get("/x").responseText).user.fullName, undefined);
  globalThis.XMLHttpRequest = before;
});

/** Exécute du code instrumenté sur une réponse observée ; renvoie les champs signalés et le résultat. */
function runCopy(source, data = { id: 1, full_name: "Ama", status: "PAID", address: { city: "Lomé" } }, other) {
  const w = watch();
  const app = { interceptors: { response: { use: (ok) => { app.ok = ok; return 0; }, eject() {} } } };
  w.axios(app);
  const receive = (body, url) => app.ok({ data: body, status: 200, config: { method: "get", url } }).data;
  const code = instrument(`export function run(u, v) { ${source} }`, { file: "/a.js" })?.code ?? `export function run(u, v) { ${source} }`;
  const run = new Function(`${code.replace("export function", "function").replace(/^export /gm, "")}\nreturn run;`)();
  try {
    const result = run(receive(data, "/u"), other && receive(other, "/v"));
    const found = w.report().flatMap((c) => c.findings.map((f) => `${f.level} ${f.kind === "missing-field" ? "" : `${f.kind} `}${f.field}`));
    return { found, result };
  } finally { w.uninstall(); }
}

test("copies suivies : étalement, Object.assign, reste, copie de copie", () => {
  for (const source of [
    "const c = { ...u, extra: 1 }; return `${c.fullName}`;",
    "const c = Object.assign({}, u, { extra: 1 }); return `${c.fullName}`;",
    "const { id, ...c } = u; return `${c.fullName}`;",
    "const a = { ...u }; const c = { ...a, b: { ...a.address } }; return `${c.fullName}`;",
    "const c = [u].map((x) => ({ ...x }))[0]; return `${c.fullName}`;",
  ]) assert.deepEqual(runCopy(source), { found: ["probable fullName"], result: "undefined" }, source);
  assert.deepEqual(runCopy("const c = { ...u, address: { ...u.address } }; return `${c.address.town}`;").found, ["probable address.town"]); // copie dans la copie
  assert.deepEqual(runCopy("const c = { ...u }; return `${c.address.town}`;").found, ["probable address.town"]);
});

test("copies : ce que le code ajoute ou retire lui-même n'est jamais une alerte", () => {
  for (const source of [
    "const rows = [{ ...u, selected: true }, { ...u }]; return rows.map((r) => `${r.selected}`).join();",
    "const c = { ...u }; const before = `${c.note}`; c.note = 'x'; return before;",
    "const { id, ...c } = u; return `${c.id}`;",
    "const c = { ...u, status: 'paid' }; return c.status === 'PAID';", // valeur du code, pas de l'API
    "const c = { ...u, filter: {} }; return `${c.filter.text}`;",
    "const c = { ...{ size: 1 }, ...u }; return `${c.size}`;",
  ]) assert.deepEqual(runCopy(source).found, [], source);
  assert.deepEqual(runCopy("const c = { ...u, ...v }; return `${c.absent}`;", undefined, { b: 1 }).found, []); // deux réponses mélangées
  assert.deepEqual(runCopy("const c = { ...u, x: v?.y }; return `${u.fullName}`;").found, ["probable fullName"]);
});

test("copies : le résultat du code ne change pas", () => {
  for (const source of [
    "const c = { ...u, id: 2, ...{ z: 1 } }; delete c.status; c.k = { a: 1 }; return JSON.stringify([c, Object.keys(c), 'id' in c, c.k === c.k]);",
    "const { id, status: s = 1, address: { city }, ...rest } = u; return JSON.stringify([id, s, city, rest]);",
    "const { a = 1, ...rest } = null ?? {}; return JSON.stringify([a, rest]);",
    "let n = 0; const f = () => { n++; return u; }; const c = { ...f(), ...(n ? { n } : {}) }; return JSON.stringify([c, n]);",
    "const c = Object.freeze({ ...u, k: { a: 1 } }); return JSON.stringify([c.k.a, c.address.city, Object.isFrozen(c)]);",
    "try { return { ...u, x: null.y }; } catch (e) { return JSON.stringify({ ...u, y: 1 }); }",
    "for (const { id, ...r } of [u]) return JSON.stringify(r);",
    "const g = ({ id, ...r }) => r; return JSON.stringify(g({ ...u }));",
  ]) {
    const plain = new Function("u", source)({ id: 1, full_name: "Ama", status: "PAID", address: { city: "Lomé" } });
    assert.equal(runCopy(source).result, plain, source);
  }
});

test("composant qui reçoit un objet étalé : ses propriétés facultatives ne sont pas des champs de l'API", () => {
  assert.deepEqual(runCopy("const _jsx = (type, props) => type(props); return _jsx((p) => `${p.onClick}`, { ...u });").found, []);
});
