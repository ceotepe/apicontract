#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { analyze, checkContract, makeContract, mergeContracts, mergeSessions } from "../src/index.js";
import { toHtml, toText } from "../src/report.js";
import { apicontract } from "../src/vite.js";

const HELP = `apicontract <commande> <dossier du front> [options]

  watch    lance le front avec l'observation, sans modifier ses fichiers
  report   affiche les écarts trouvés (--html FICHIER pour une page)
  save     enregistre le contrat, ou le complète s'il existe (--replace pour repartir de zéro)
  check    compare la session au contrat ; code 1 si un écart probable ou un changement lu par le front

Options
  --port 3031                      port du serveur d'observation
  --api http://localhost:8800      API locale vers laquelle relayer
  --origin http://localhost:3030   origine déjà acceptée par l'API
  --proxy /api,/socket.io          chemins relayés
  --host-env VITE_HOST_API         variable du front contenant l'adresse de l'API (vidée pour passer par le relais)
  --all                            montre aussi les changements sur des champs que le front ne lit pas
  --fresh                          oublie les sessions précédentes
  --name NOM                       nom des fichiers (défaut : dossier du front)`;

const { positionals: [command, dir], values: opt } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: "string", default: "3031" }, api: { type: "string", default: "http://localhost:8800" },
    origin: { type: "string", default: "http://localhost:3030" }, proxy: { type: "string", default: "/api,/socket.io,/uploads,/public" },
    "host-env": { type: "string", default: "VITE_HOST_API" }, fresh: { type: "boolean", default: false }, replace: { type: "boolean", default: false }, all: { type: "boolean", default: false },
    name: { type: "string" }, html: { type: "string" }, help: { type: "boolean", short: "h", default: false },
  },
});
const fail = (message) => { console.error(message); process.exit(2); };
if (opt.help || !["watch", "report", "save", "check"].includes(command) || !dir) { console.log(HELP); process.exit(opt.help ? 0 : 2); }

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const client = resolve(dir);
if (!existsSync(join(client, "package.json"))) fail(`Pas de package.json dans ${client}`);
const parent = basename(dirname(client));
const data = join(here, "reports", opt.name ?? (["client", "front", "frontend", "web"].includes(basename(client)) ? parent : basename(client)));
const files = { session: join(data, "session.json"), contract: join(data, "contract.json"), config: join(data, "ignore.json") };
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
const ignore = read(files.config) ?? [];

if (command === "watch") {
  const api = new URL(opt.api);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(api.hostname)) fail("Refus : l'observation ne se branche que sur une API locale.");
  process.chdir(client);
  process.env[opt["host-env"]] = "";
  const require = createRequire(join(client, "package.json"));
  const vite = await import(pathToFileURL(join(dirname(require.resolve("vite/package.json")), "dist/node/index.js")).href);
  const loaded = await vite.loadConfigFromFile({ command: "serve", mode: "development" }, undefined, client);
  const proxy = Object.fromEntries(opt.proxy.split(",").map((p) => [p, { target: api.origin, changeOrigin: true, ws: p === "/socket.io", headers: { origin: opt.origin } }]));
  const config = vite.mergeConfig(loaded?.config ?? {}, {
    configFile: false, root: client, cacheDir: join(here, ".cache", basename(data)),
    server: { port: Number(opt.port), strictPort: true, proxy, open: false, fs: { allow: [client, here] } },
  });
  const own = (config.plugins ?? []).flat(Infinity).filter((p) => p && p.name !== "vite-plugin-checker"); // ESLint tourne déjà ailleurs
  config.plugins = [...own, ...apicontract({ sessionFile: files.session, contractFile: files.contract, ignore, fresh: opt.fresh })];
  const server = await vite.createServer(config);
  await server.listen();
  server.printUrls();
  console.log(`API relayée : ${api.origin}\nRapport : http://localhost:${opt.port}/__apicontract`);
} else {
  const raw = read(files.session);
  if (!raw) fail("Aucune session observée : lance d'abord « apicontract watch ».");
  const session = mergeSessions([raw]);
  const contract = read(files.contract);
  if (command === "save") {
    mkdirSync(data, { recursive: true });
    const now = makeContract(session);
    writeFileSync(files.contract, JSON.stringify(contract && !opt.replace ? mergeContracts(contract, now) : now).replace(/(:\{|\},)(?=")/g, "$1\n"));
    console.log(`Contrat enregistré : ${Object.keys(session.routes).length} route(s), ${files.contract}`);
  } else {
    if (command === "check" && !contract) fail("Aucun contrat : lance d'abord « apicontract save ».");
    const result = { causes: analyze(session, { ignore }), changes: contract && checkContract(contract, session), routes: Object.keys(session.routes) };
    if (opt.html) writeFileSync(resolve(opt.html), toHtml(result));
    console.log(toText(result, { all: opt.all }));
    if (command === "check" && (result.causes.some((c) => c.level === "probable") || result.changes.some((c) => c.breaking))) process.exitCode = 1;
  }
}
