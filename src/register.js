/**
 * Observe une API Express sans modifier ses fichiers :
 *   node --import /chemin/apicontract/src/register.js server.js
 * Le middleware est ajouté juste après le premier app.use(express.json()). Jamais en production.
 */
import * as nodeModule from "node:module";
import { join } from "node:path";
import { trackCopy, watchExpress } from "./api.js";
import { instrumentServer } from "./server.js";

if (process.env.NODE_ENV === "production") console.warn("apicontract : ignoré, NODE_ENV=production");
else {
  let express;
  try { express = nodeModule.createRequire(join(process.cwd(), "package.json"))("express"); } catch { /* ce processus n'utilise pas Express */ }
  if (express?.application) {
    globalThis.__apicontractCopy = trackCopy;
    // En mémoire seulement, au chargement des fichiers de l'API (Node 22.15 ou plus récent).
    nodeModule.registerHooks?.({
      load(url, context, nextLoad) {
        const result = nextLoad(url, context);
        if (!result.source || !["module", "commonjs"].includes(result.format) || !url.startsWith("file:") || url.includes("/node_modules/")) return result;
        const source = instrumentServer(typeof result.source === "string" ? result.source : Buffer.from(result.source).toString("utf8"));
        return source === null ? result : { ...result, source };
      },
    });
    const { middleware } = watchExpress({ reportTo: process.env.APICONTRACT_URL ?? "http://localhost:3031/__apicontract", group: process.env.APICONTRACT_GROUP });
    const { use } = express.application;
    const plugged = new WeakSet();
    express.application.use = function patchedUse(...args) {
      const result = use.apply(this, args);
      if (!plugged.has(this) && args.some((a) => a?.name === "jsonParser")) {
        plugged.add(this);
        use.call(this, middleware);
      }
      return result;
    };
  }
}
