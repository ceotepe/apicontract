#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { analyze, checkContract, makeContract, mergeContracts, mergeSessions } from "../src/index.js";
import { languages, messages } from "../src/messages.js";
import { isLocal, relay } from "../src/proxy.js";
import { toHtml, toText } from "../src/report.js";
import { apicontract } from "../src/vite.js";

const fail = (message) => { console.error(message); process.exit(2); };
const parsed = () => { try { return parseArgs(accepted); } catch (e) { return fail(`${e.message.split(". ")[0]}\napicontract --help`); } };
const accepted = {
  allowPositionals: true,
  options: {
    port: { type: "string", default: "3031" }, api: { type: "string" },
    origin: { type: "string" }, proxy: { type: "string" },
    "host-env": { type: "string", default: "VITE_HOST_API" }, fresh: { type: "boolean", default: false }, replace: { type: "boolean", default: false }, all: { type: "boolean", default: false },
    name: { type: "string" }, html: { type: "string" }, data: { type: "string" }, lang: { type: "string", default: "en" }, help: { type: "boolean", short: "h", default: false },
  },
};
const { positionals: [command, dir], values: opt } = parsed();
const say = messages(opt.lang);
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
const read = (file) => { try { return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null; } catch { return fail(say.unreadable(file)); } };
const ignore = read(files.config) ?? [];

if (command === "watch") {
  if (!/^\d{1,5}$/.test(opt.port) || opt.port < 1 || opt.port > 65535) fail(say.badPort(opt.port));
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(opt.api ?? "")) opt.api = `http://${opt.api}`;
  if (opt.api && !isLocal(opt.api)) fail(say.localOnly);
  process.chdir(client);
  process.env[opt["host-env"]] = "";
  const require = createRequire(join(client, "package.json"));
  let vitePackage;
  try { vitePackage = require.resolve("vite/package.json"); } catch { fail(say.noVite(client)); }
  const vite = await import(pathToFileURL(join(dirname(vitePackage), "dist/node/index.js")).href);
  const loaded = await vite.loadConfigFromFile({ command: "serve", mode: "development" }, undefined, client);
  const { proxy, api, skipped } = relay(loaded?.config?.server, { api: opt.api, origin: opt.origin, paths: opt.proxy?.split(",") });
  if (skipped.length) console.warn(say.skipped(skipped.join(", ")));
  const config = vite.mergeConfig(loaded?.config ?? {}, {
    configFile: false, root: client, cacheDir: join(here, ".cache", basename(data)),
    server: { port: Number(opt.port), strictPort: true, open: false, fs: { allow: [client, here] } },
  });
  config.server.proxy = proxy; // remplace les règles du front au lieu de s'y ajouter
  const own = (config.plugins ?? []).flat(Infinity).filter((p) => p && p.name !== "vite-plugin-checker"); // ESLint tourne déjà ailleurs
  config.plugins = [...own, ...apicontract({ sessionFile: files.session, contractFile: files.contract, ignore, lang: opt.lang, fresh: opt.fresh })];
  const server = await vite.createServer(config);
  try { await server.listen(); } catch (e) {
    if (!/already in use|EADDRINUSE/.test(e.message)) throw e;
    fail(say.busyPort(opt.port));
  }
  server.printUrls();
  console.log(say.relayed(api, `http://localhost:${opt.port}/__apicontract`));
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
