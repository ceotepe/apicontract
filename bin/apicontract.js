#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { analyze, checkContract, makeContract, mergeContracts, mergeSessions } from "../src/index.js";
import { languages, messages } from "../src/messages.js";
import { toHtml, toText } from "../src/report.js";
import { apicontract } from "../src/vite.js";

const { positionals: [command, dir], values: opt } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: "string", default: "3031" }, api: { type: "string", default: "http://localhost:8800" },
    origin: { type: "string", default: "http://localhost:3030" }, proxy: { type: "string", default: "/api,/socket.io,/uploads,/public" },
    "host-env": { type: "string", default: "VITE_HOST_API" }, fresh: { type: "boolean", default: false }, replace: { type: "boolean", default: false }, all: { type: "boolean", default: false },
    name: { type: "string" }, html: { type: "string" }, data: { type: "string" }, lang: { type: "string", default: "en" }, help: { type: "boolean", short: "h", default: false },
  },
});
const say = messages(opt.lang);
const fail = (message) => { console.error(message); process.exit(2); };
if (opt.help || !["watch", "report", "save", "check"].includes(command) || !dir) { console.log(say.help); process.exit(opt.help ? 0 : 2); }
if (!languages[opt.lang]) fail(`--lang: ${Object.keys(languages).join(", ")}`);

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const client = resolve(dir);
if (!existsSync(join(client, "package.json"))) fail(say.noPackage(client));
const parent = basename(dirname(client));
// Installé par npm : les données vont dans le dossier courant, pas dans node_modules où elles seraient perdues.
const store = opt.data ? resolve(opt.data) : here.split(/[\\/]/).includes("node_modules") ? resolve(".apicontract") : join(here, "reports");
const data = join(store, opt.name ?? (["client", "front", "frontend", "web"].includes(basename(client)) ? parent : basename(client)));
const files = { session: join(data, "session.json"), contract: join(data, "contract.json"), config: join(data, "ignore.json") };
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
const ignore = read(files.config) ?? [];

if (command === "watch") {
  const api = new URL(opt.api);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(api.hostname)) fail(say.localOnly);
  process.chdir(client);
  process.env[opt["host-env"]] = "";
  const require = createRequire(join(client, "package.json"));
  let vitePackage;
  try { vitePackage = require.resolve("vite/package.json"); } catch { fail(say.noVite(client)); }
  const vite = await import(pathToFileURL(join(dirname(vitePackage), "dist/node/index.js")).href);
  const loaded = await vite.loadConfigFromFile({ command: "serve", mode: "development" }, undefined, client);
  const proxy = Object.fromEntries(opt.proxy.split(",").map((p) => [p, { target: api.origin, changeOrigin: true, ws: p === "/socket.io", headers: { origin: opt.origin } }]));
  const config = vite.mergeConfig(loaded?.config ?? {}, {
    configFile: false, root: client, cacheDir: join(here, ".cache", basename(data)),
    server: { port: Number(opt.port), strictPort: true, proxy, open: false, fs: { allow: [client, here] } },
  });
  const own = (config.plugins ?? []).flat(Infinity).filter((p) => p && p.name !== "vite-plugin-checker"); // ESLint tourne déjà ailleurs
  config.plugins = [...own, ...apicontract({ sessionFile: files.session, contractFile: files.contract, ignore, lang: opt.lang, fresh: opt.fresh })];
  const server = await vite.createServer(config);
  await server.listen();
  server.printUrls();
  console.log(say.relayed(api.origin, `http://localhost:${opt.port}/__apicontract`));
} else {
  const raw = read(files.session);
  if (!raw) fail(say.noSession);
  const session = mergeSessions([raw]);
  const contract = read(files.contract);
  if (command === "save") {
    mkdirSync(data, { recursive: true });
    const now = makeContract(session);
    writeFileSync(files.contract, JSON.stringify(contract && !opt.replace ? mergeContracts(contract, now) : now).replace(/(:\{|\},)(?=")/g, "$1\n"));
    console.log(say.saved(Object.keys(session.routes).length, files.contract));
  } else {
    if (command === "check" && !contract) fail(say.noContract);
    const result = { causes: analyze(session, { ignore, lang: opt.lang }), changes: contract && checkContract(contract, session, { lang: opt.lang }), routes: Object.keys(session.routes) };
    if (opt.html) writeFileSync(resolve(opt.html), toHtml(result, { lang: opt.lang }));
    console.log(toText(result, { all: opt.all, lang: opt.lang }));
    if (command === "check" && (result.causes.some((c) => c.level === "probable") || result.changes.some((c) => c.breaking))) process.exitCode = 1;
  }
}
