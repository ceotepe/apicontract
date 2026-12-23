import assert from "node:assert/strict";
import { test } from "node:test";
import axios from "axios";
import { observe } from "../src/observe.js";
import { watch } from "../src/index.js";

const watchAxios = (http) => { const w = watch(); w.axios(http); return w; };

const sample = () => ({ items: [{ id: 2, tags: ["b"] }, { id: 1, tags: [] }], page: 1, none: null });
const quiet = (v) => { const missing = []; return [observe(v, { onMissing: (p) => missing.push(p) }), missing]; };

test("copie, JSON, tri, déstructuration : même résultat et aucune alerte", async () => {
  const [o, missing] = quiet(sample());
  assert.deepEqual(JSON.parse(JSON.stringify(o)), sample());
  assert.deepEqual({ ...o }, sample());
  assert.ok(Array.isArray(o.items));
  assert.deepEqual([...o.items].sort((a, b) => a.id - b.id).map(({ id }) => id), [1, 2]);
  assert.equal(await o, o);
  assert.deepEqual(missing, []);
});

test("l'identité des objets est stable (dépendances React, ===)", () => {
  const [o] = quiet(sample());
  assert.equal(o.items, o.items);
  assert.ok(o.items.includes(o.items[0]));
});

test("les écritures du front passent et ne déclenchent rien", () => {
  const [o, missing] = quiet(sample());
  o.items[0].selected = true;
  assert.equal(o.items[0].selected, true);
  o.items.push({ id: 3 });
  assert.equal(o.items.length, 3);
  assert.deepEqual(missing, []);
});

test("objet gelé : pas d'exception", () => {
  const frozen = Object.freeze({ a: Object.freeze({ b: 1 }) });
  const [o] = quiet(frozen);
  assert.equal(o.a.b, 1);
});

test("structuredClone fonctionne sur une réponse observée, et l'original est rétabli ensuite", () => {
  const original = globalThis.structuredClone;
  const w = watchAxios(axios.create());
  const [o] = quiet(sample());
  assert.deepEqual(structuredClone(o), sample());
  assert.throws(() => structuredClone(() => {}), { name: "DataCloneError" });
  w.uninstall();
  assert.equal(globalThis.structuredClone, original);
});

test("une réponse déjà observée n'est pas observée deux fois", () => {
  const [o] = quiet(sample());
  assert.equal(observe(o, {}), o);
});

const fakeAxios = (bodies) => axios.create({ adapter: async (config) => ({ data: bodies.shift(), status: 200, statusText: "OK", headers: {}, config }) });

test("un champ facultatif n'est plus signalé une fois vu sur la même route", async () => {
  const http = fakeAxios([{ product: { id: 1 } }, { product: { id: 2, promo: { label: "x" } } }]);
  const w = watchAxios(http);
  const a = await http.get("/api/products/1");
  void a.data.product.promo?.label;
  assert.deepEqual(w.report().flatMap((c) => c.findings).map((f) => f.field), ["product.promo"]);
  await http.get("/api/products/2");
  assert.deepEqual(w.report(), []);
});

test("sondes de bibliothèques ignorées, identifiants cuid regroupés", async () => {
  const http = fakeAxios([{ a: 1 }]);
  const w = watchAxios(http);
  const { data } = await http.get("/api/product/sheet/cabcdefghijklmnopqrstuvwx");
  void data["@@toStringTag"];
  assert.deepEqual(w.report(), []);
  assert.deepEqual(Object.keys(w.snapshot().routes), ["GET /api/product/sheet/:id"]);
});

test("les blobs et textes ne sont pas touchés", async () => {
  const blob = new Blob(["x"]);
  const http = fakeAxios([blob, "texte"]);
  watchAxios(http);
  assert.equal((await http.get("/f")).data, blob);
  assert.equal((await http.get("/t")).data, "texte");
});
