import { parse } from "acorn";
import MagicString from "magic-string";

/** req.body, req.query, avec ou sans « || {} ». */
const isRequestPart = (node) => {
  if (node?.type === "LogicalExpression") return isRequestPart(node.left);
  if (node?.type === "ChainExpression") return isRequestPart(node.expression);
  return node?.type === "MemberExpression" && !node.computed && ["body", "query"].includes(node.property.name);
};

/**
 * « const { id, ...rest } = req.body » fait une copie qui échappe à l'observation : on la remplace par une copie suivie.
 * De même pour « const src = { ...rest, ...ligne } », y compris dans une fonction appelée : au moment de l'exécution,
 * seule la copie d'un corps observé est suivie, les autres objets sont rendus tels quels.
 * Rend null si le fichier n'est pas concerné ou n'est pas lisible. Les numéros de ligne ne changent pas.
 */
export function instrumentServer(code) {
  if (!code.includes("...")) return null;
  let tree;
  for (const sourceType of ["module", "script"]) {
    try { tree = parse(code, { ecmaVersion: "latest", sourceType, allowHashBang: true, allowReturnOutsideFunction: true }); break; } catch { /* essai suivant */ }
  }
  if (!tree) return null;
  const out = new MagicString(code);
  const track = "(globalThis.__apicontractCopy ?? ((_, c) => c))";
  let count = 0;
  const visit = (node, parent) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "VariableDeclaration" && !/^For/.test(parent?.type)) {
      for (const { id, init } of node.declarations) {
        if (id.type === "Identifier" && init?.type === "ObjectExpression") {
          const sources = init.properties.filter((p) => p.type === "SpreadElement" && p.argument.type === "Identifier").map((p) => p.argument.name);
          if (sources.length) { out.appendRight(init.start, `${track}([${sources}], `); out.prependLeft(init.end, ")"); count++; }
        }
        const rest = id.type === "ObjectPattern" && id.properties.at(-1);
        if (!rest || rest.type !== "RestElement" || rest.argument.type !== "Identifier" || !isRequestPart(init)) continue;
        const copy = `__apc_copy${count++}`;
        out.overwrite(rest.argument.start, rest.argument.end, copy);
        out.appendLeft(init.end, `, ${rest.argument.name} = ${track}([${code.slice(init.start, init.end)}], ${copy})`);
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach((v) => visit(v, node));
      else if (value && typeof value === "object") visit(value, node);
    }
  };
  visit(tree, null);
  return count ? out.toString() : null;
}
