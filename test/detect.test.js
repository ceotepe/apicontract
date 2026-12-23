import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import axios from "axios";
import { instrument, makeContract, mergeContracts, mergeSessions, watch } from "../src/index.js";

const fake = (body) => axios.create({ adapter: async (config) => ({ data: body, status: 200, statusText: "OK", headers: {}, config }) });
const run = (code, scope = {}) => new Function(...Object.keys(scope), instrument(code)?.code ?? code)(...Object.values(scope));

/** Exécute du code instrumenté sur une réponse observée. */
async function live(body, code, route = "/api/x") {
  const http = fake(body);
  const w = watch();
  w.axios(http);
  const { data } = await http.get(route);
  try { run(`__out((function () { ${code} })());`, { data, __out() {} }); } catch (e) { w.captureError(e); }
  w.uninstall();
  return { list: w.report().flatMap((c) => c.findings), raw: JSON.stringify(w.snapshot()) };
}
const kinds = async (...args) => (await live(...args)).list.map((f) => `${f.kind} ${f.level}`);

test("valeurs écrites autrement : codes et types signalés, texte libre à vérifier, écriture gérée ignorée", async () => {
  assert.deepEqual(await kinds({ s: "PAID" }, "return data.s === 'paid';"), ["valeur-differente probable"]);
  assert.deepEqual(await kinds({ s: "1" }, "return data.s === 1;"), ["valeur-differente probable"]);
  assert.deepEqual(await kinds({ s: "1" }, "return data.s == 1;"), []);
  assert.deepEqual(await kinds({ s: "Riz" }, "return data.s === 'RIZ' || data.s === 'riz';"), ["valeur-differente a-verifier"]);
  assert.deepEqual(await kinds({ s: "PAID" }, "return data.s === 'paid' || data.s === 'PAID';"), []);
  assert.deepEqual(await kinds({ s: "paid" }, "var L = { PAID: 'Payée' }; return L[data.s];"), ["valeur-differente probable"]);
  assert.deepEqual(await kinds({ s: "autre" }, "var L = { PAID: 'Payée' }; return L[data.s];"), []);
});

test("objet utilisé comme un texte ou un nombre", async () => {
  assert.deepEqual(await kinds({ t: { a: 1 } }, "return `${data.t}`;"), ["objet-converti probable"]);
  assert.deepEqual(await kinds({ t: { a: 1 } }, "return Number(data.t);"), ["objet-converti probable"]);
  assert.deepEqual(await kinds({ t: ["a", "b"] }, "return `${data.t}`;"), []);
});

test("nombre illisible : probable, à vérifier si le code prévoit un repli", async () => {
  assert.deepEqual(await kinds({ p: "12 F" }, "return Number(data.p);"), ["calcul-invalide probable"]);
  assert.deepEqual(await kinds({ p: "abc" }, "return Number(data.p) || 0;"), ["calcul-invalide a-verifier"]);
});

test("colonne de tableau : le champ lu par la bibliothèque compte comme lu par le code", () => {
  const { code } = instrument(`const columns = [
  { field: "phone", headerName: "Tél." },
  { field: "actions", type: "actions", getActions: () => [] },
  { field: "name", renderCell: (params) => params.row.name },
  { field: "city", renderCell: (params) => params.value },
  { field: "sum", valueGetter: (v, row) => row.a },
];`, { file: "/src/list.jsx" });
  assert.deepEqual(JSON.parse(code.match(/__apc\.f\((.*)\);$/)[1]), { phone: "/src/list.jsx:2:5", city: "/src/list.jsx:5:5" });
});

test("données sensibles signalées sans jamais être enregistrées", async () => {
  const hash = `$2b$10$${"a".repeat(53)}`;
  const jwt = `eyJ${"a".repeat(20)}.eyJ${"b".repeat(20)}.${"c".repeat(20)}`;
  const { list, raw } = await live({ users: [{ password: hash, digest: hash, token: jwt, passwordChange: true, smtpPassword: "azerty" }] }, "return 1;");
  assert.deepEqual(list.map((f) => f.field).sort(), ["users[].digest", "users[].password", "users[].smtpPassword", "users[].token"]);
  assert.ok(!raw.includes(hash) && !raw.includes(jwt) && !raw.includes("azerty"));
  assert.deepEqual(await kinds({ accessToken: jwt }, "return 1;", "/api/auth/login"), []);
});

test("le code instrumenté garde le même sens pour switch, includes et dictionnaires", () => {
  for (const active of [false, true]) {
    const w = active ? watch() : null;
    let out;
    run(`var n = 0; var key = () => { n++; return "a"; }; var D = { a: 1, f() { return this.a; } };
      var i = 0; D[key()] += 1; D["b"] = 5; D[key()]++; for (D[key()] of [7]);
      switch (key()) { case "a": i = 1; break; default: i = 2; }
      __out([n, i, D.a, D["f"](), ["a", "b"].includes(key()), typeof D === "object", D?.[key()]]);`, { __out: (v) => { out = v; } });
    // n est lu avant les deux derniers appels à key()
    assert.deepEqual(out, [4, 1, 7, 7, true, true, 7]);
    w?.uninstall();
  }
});

test("contrat : parent parfois null, contrats réunis", async () => {
  const snap = async (body) => {
    const http = fake(body);
    const w = watch();
    w.axios(http);
    await http.get("/api/p");
    w.uninstall();
    return makeContract(mergeSessions([w.snapshot()]));
  };
  const a = await snap({ rows: [{ c: { name: "A" } }, { c: null }] });
  assert.equal(a.routes["GET /api/p"]["rows[].c.name"].always, true);
  const both = mergeContracts(a, await snap({ rows: [{ c: { phone: "1" } }] })).routes["GET /api/p"];
  assert.equal(both["rows[].c.name"].always, false);
  assert.deepEqual(both["rows[].c"].types, ["null", "object"]);
  assert.equal(mergeContracts(a, await snap({ rows: [] })).routes["GET /api/p"]["rows[].c.name"].always, true);
});

test("API lancée avec --import register : rapport envoyé, réponses inchangées", async () => {
  const received = [];
  const sink = createServer((req, res) => {
    let s = "";
    req.on("data", (d) => { s += d; }).on("end", () => { received.push(JSON.parse(s)); res.end(); });
  });
  await new Promise((r) => { sink.listen(0, "127.0.0.1", r); });
  const code = `import express from "express"; import { updateUser } from "./test/fixtures/update-user.js"; const app = express(); app.use(express.json());
    app.post("/api/users/:id", (req, res) => res.json({ got: req.body.first_name ?? null, copy: { ...req.body }, q: req.query.page }));
    app.put("/api/users/:id", (req, res) => res.json({ got: req.body.first_name ?? null }));
    app.patch("/api/users/:id", updateUser);
    const s = app.listen(0, "127.0.0.1", () => console.log(s.address().port));`;
  const child = spawn(process.execPath, ["--import", new URL("../src/register.js", import.meta.url).href, "--input-type=module", "-e", code], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, NODE_ENV: "development", APICONTRACT_URL: `http://127.0.0.1:${sink.address().port}` },
  });
  try {
    const port = await new Promise((r) => { child.stdout.once("data", (d) => r(Number(d))); });
    const send = (method, path, body) => fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.deepEqual(await (await send("POST", "/api/users/4?page=2", { firstName: "Ama" })).json(), { got: null, copy: { firstName: "Ama" }, q: "2" });
    await send("PUT", "/api/users/4", { firstName: "Ama" });
    await send("PATCH", "/api/users/4", { firstName: "Ama" });
    assert.equal((await send("POST", "/api/inconnu/12", {})).status, 404);
    for (let i = 0; i < 40 && !received.length; i++) await new Promise((r) => { setTimeout(r, 100); });
    const { session } = received.at(-1);
    assert.deepEqual(session.unmatched, ["POST /api/inconnu/:id"]);
    assert.deepEqual(session.requests["PUT /api/users/:id|body"].missing, ["first_name"]);
    assert.deepEqual(session.requests["PATCH /api/users/:id|body"], { route: "PATCH /api/users/:id", part: "body", unread: ["firstName"], missing: ["first_name"], done: true });
    assert.doesNotMatch(JSON.stringify(received), /Ama/);
  } finally {
    child.kill();
    sink.close();
  }
});

test("absences prévues : calcul remplacé, liste testée, liste filtrée, paramètre par défaut, clé d'une fiche liée", async () => {
  const levels = async (body, code) => (await kinds(body, code)).map((k) => k.split(" ")[1]);
  assert.deepEqual(await levels({ id: 1 }, "return (data.sold / data.total) * 100 || 0;"), ["a-verifier", "a-verifier"]);
  assert.ok((await levels({ id: 1 }, "return (data.sold / data.total) * 100 ?? 0;")).includes("probable"));
  assert.deepEqual(await levels({ id: 1 }, "return Array.isArray(data.photos) ? data.photos : [];"), ["a-verifier"]);
  assert.deepEqual(await levels({ id: 1 }, "return [data.city, data.zip].filter(Boolean).join(' ');"), ["a-verifier", "a-verifier"]);
  assert.ok((await levels({ id: 1 }, "return [data.city, data.zip].join(' ');")).includes("probable"));
  assert.deepEqual(await levels({ id: 1 }, "function f(v, p = v.product) { return p?.photo; } return f(data);"), ["a-verifier"]);
  assert.deepEqual(await levels({ id: 1 }, "function f(v, p = v.product) { return `${p}`; } return f(data);"), ["probable"]);
  assert.deepEqual(await levels({ serviceId: 1 }, "return data.service?.promo ?? true;"), ["a-verifier"]);
  assert.deepEqual(await levels({ serviceId: 1 }, "return `${data.service}`;"), ["probable"]);
  assert.deepEqual(await levels({ mode: "NEAREST" }, "return Number.isNaN(Number(data.mode)) ? data.mode : 0;"), []);
  assert.deepEqual(await levels({ mode: "NEAREST" }, "return Number(data.mode) + 1;"), ["probable"]);
});

test("corps de requête : copie suivie, envoi de fichier lu après coup, refus et lectures de l'API", async () => {
  const { instrumentServer } = await import("../src/server.js");
  const { trackCopy, watchExpress } = await import("../src/api.js");
  globalThis.__apicontractCopy = trackCopy;
  /** late : le corps arrive après le middleware, comme avec multer. */
  const send = (handler, body, { late = false, status = 200 } = {}) => {
    const { middleware, report } = watchExpress();
    const done = [];
    const req = { method: "POST", originalUrl: "/x", baseUrl: "", route: { path: "/x" }, query: {}, body: late ? {} : { ...body }, readableEnded: !late };
    middleware(req, { statusCode: status, on: (_, f) => done.push(f) }, () => {});
    if (late) {
      req.body = Object.create(null);
      for (const [k, v] of Object.entries(body)) if (!req.body[k]) req.body[k] = v; // multer relit avant d'écrire
      req.readableEnded = true;
    }
    const code = `(function (req) { ${handler} })`;
    const result = (0, eval)(instrumentServer(code) ?? code)(req);
    done.forEach((f) => f());
    return { result, found: report().flatMap((c) => c.findings).map((f) => `${f.level} ${f.reasons[0]}`) };
  };
  const pair = ["probable le front envoie « fullName », l'API lit « full_name »"];
  const body = { fullName: "Ama", city: "Lomé" };
  for (const late of [false, true]) {
    assert.deepEqual(send("const { ...inputs } = req.body; return [inputs.full_name, inputs.city];", body, { late }).found, pair);
    assert.deepEqual(send("const { city, ...inputs } = req.body || {}; return inputs.full_name;", body, { late }).found, pair);
    assert.deepEqual(send("return [req.body.full_name, req.body.city];", body, { late }).found, pair);
    assert.deepEqual(send("const { ...inputs } = req.body; return [inputs.fullName, inputs.city, inputs.phone];", body, { late }).found, []);
    assert.deepEqual(send("const { ...inputs } = req.body; return { ...inputs };", body, { late }), { result: body, found: [] });
    assert.deepEqual(send("const { ...inputs } = req.body; return inputs.fullName;", body, { late }).found, ["a-verifier envoyé mais jamais lu par l'API : city"]);
  }
  assert.deepEqual(send("return req.body.fullName;", body, { status: 400 }).found, []);
  assert.deepEqual(send("return req.body.name;", { name: "Ama", note: "", files: [], end: "null" }).found, []); // champs laissés vides
  assert.deepEqual(send("return req.body.categoryId;", { category: "Riz" }).found, ["probable le front envoie « category », l'API lit « categoryId »"]);
  const helper = "const build = (base, row) => { const src = { ...base, ...row }; return [src.full_name, src.city]; }; const { ...inputs } = req.body;";
  assert.deepEqual(send(`${helper} return build(inputs, { n: 1 });`, body), { result: [undefined, "Lomé"], found: pair });
  assert.deepEqual(send("const { ...inputs } = req.body; const data = { ...inputs, at: 1 }; return { ...data };", body), { result: { ...body, at: 1 }, found: [] });
  assert.deepEqual(send("const { ...inputs } = req.body; return inputs.title;", { champ: "x" }, { status: 400 }).found, ["a-verifier envoyé mais jamais lu par l'API : champ ; lu mais non envoyé : title"]);
  assert.equal(instrumentServer("for (const { ...a } of req.body) {}"), null);
});

test("un cache qui relit toute la réponse ne cache pas les lectures du code, et reste rapide", async () => {
  const { hash } = await import("./fixtures/deps/cache.js");
  const http = fake({ users: Array.from({ length: 5000 }, (_, id) => ({ id, name: `n${id}`, city: "Lomé", phone: "9" })) });
  const w = watch();
  w.axios(http);
  const { data } = await http.get("/api/users");
  const start = performance.now();
  for (let i = 0; i < 5; i++) hash(data);
  const spent = performance.now() - start;
  await new Promise((r) => { setTimeout(r, 300); });
  void data.users[3].name;
  w.uninstall();
  assert.deepEqual(w.snapshot().routes["GET /api/users"].read, ["users", "users[]", "users[].name"]);
  assert.ok(spent < 1000, `${Math.round(spent)} ms pour 100 000 lectures`);
});

test("lignes gelées après coup (MUI DataGrid) : toujours observées", async () => {
  const { list } = await live({ rows: [{ full_name: "Ama", agency: { name: "Lomé" } }] }, "Object.freeze(data.rows); Object.freeze(data.rows[0]); return [data.rows[0].fullName, data.rows[0].agency.label, JSON.stringify(data)];");
  assert.deepEqual(list.map((f) => f.field), ["rows[].fullName", "rows[].agency.label"]);
});

test("la propriété « field » d'un composant n'est pas une colonne de tableau", async () => {
  const { instrument } = await import("../src/instrument.js");
  const columnsOf = (code) => /__apc\.f\(/.test(instrument(code, { file: "a.jsx" })?.code ?? "");
  assert.equal(columnsOf('_jsxDEV(LangCoverage, { row, field: "content" });'), false);
  assert.equal(columnsOf('_jsx(Line, { dataKey: "total" });'), true);
  assert.equal(columnsOf('const columns = [{ field: "total" }];'), true);
});

test("valeur par défaut chez le destinataire : prévue, sauf si un autre emploi ne la prévoit pas", async () => {
  const jsx = "const _jsx = (type, props) => type(props);";
  const level = async (code) => (await live({ row: { id: 1 } }, `${jsx} ${code}`)).list.map((f) => `${f.level} ${f.field}`);
  const tags = "const Tags = ({ tags }) => (tags || []).length;";
  assert.deepEqual(await level(`${tags} return _jsx(Tags, { tags: data.row.tags });`), ["a-verifier row.tags"]);
  assert.deepEqual(await level(`${tags} _jsx(Tags, { tags: data.row.tags }); return String(data.row.tags);`), ["probable row.tags"]);
  assert.deepEqual(await level("const show = (value) => value || ''; return show(data.row.city);"), ["probable row.city"]);
  assert.deepEqual(await level("const Tags = ({ tags }) => (tags === 'x' ? 'X' : tags); return _jsx(Tags, { tags: data.row.tags });"), ["probable row.tags"]);
});

test("champ rangé dans un objet imbriqué, avec un argument optionnel", async () => {
  const { list } = await live({ row: { id: 1 } }, `const _jsx = (type, props) => type(props);
    const View = ({ variant, fallback }) => (variant?.tags || fallback?.tags || []).length;
    const Tags = ({ tags }) => (tags || []).length;
    const Cell = ({ tags }) => [_jsx(Tags, { tags }), _jsx(View, { fallback: { tags } })];
    const prepare = (row) => ({ tags: row?.tags });
    return _jsx(Cell, { ...prepare(data.row) });`);
  assert.deepEqual(list.map((f) => `${f.level} ${f.field}`), ["a-verifier row.tags"]);
});
