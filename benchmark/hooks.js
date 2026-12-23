import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { instrument } from "../src/index.js";

/** Un module de front chargé avec ?instrument passe par l'instrumentation, comme avec Vite. */
registerHooks({
  load(url, context, next) {
    if (!/\/benchmark\/[^/]+\/[^/]+\/front\/.*\?instrument$/.test(url)) return next(url, context);
    const source = readFileSync(fileURLToPath(url.split("?")[0]), "utf8");
    return { format: "module", shortCircuit: true, source: instrument(source)?.code ?? source };
  },
});
