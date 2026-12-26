/**
 * Que devient une valeur absente une fois transmise à une fonction ou à un composant ?
 * Analyse statique, volontairement prudente : au moindre doute, l'absence est dite « non prévue ».
 *
 * État d'une valeur : 1 = absence prévue partout, 0 = non prévue ou inconnue,
 *                     tableau de cibles { fn, at, key } = seulement transmise plus loin.
 */
const isFunction = (n) => /Function/.test(n.type);
const SKIP = new Set(["type", "start", "end"]);

const children = (node) => Object.entries(node).flatMap(([key, v]) =>
  (SKIP.has(key) ? [] : Array.isArray(v) ? v.filter((x) => x?.type).map((x) => [key, x]) : v?.type ? [[key, v]] : []));

const nameOf = (p) => (p.computed ? null : p.key.name ?? String(p.key.value));

export const isJsx = (node) => node?.type === "CallExpression" && /^_*(jsxs?(DEV)?|createElement)\d*$/.test(node.callee.name ?? node.callee.property?.name ?? "");

/** Fonction et position qui reçoivent l'argument n° index d'un appel. JSX : les propriétés sont le premier paramètre. */
export function receiver(call, index) {
  if (call?.type !== "CallExpression" || call.optional) return null;
  if (isJsx(call)) return index === 1 && call.arguments[0]?.type === "Identifier" ? { fn: call.arguments[0].name, at: 0 } : null;
  if (call.callee.type !== "Identifier" || call.arguments.slice(0, index).some((a) => a.type === "SpreadElement")) return null;
  return { fn: call.callee.name, at: index };
}

function boundNames(pattern, out = []) {
  if (!pattern) return out;
  if (pattern.type === "Identifier") out.push(pattern);
  else if (pattern.type === "AssignmentPattern") boundNames(pattern.left, out);
  else if (pattern.type === "RestElement") boundNames(pattern.argument, out);
  else if (pattern.type === "ArrayPattern") pattern.elements.forEach((e) => boundNames(e, out));
  else if (pattern.type === "ObjectPattern") pattern.properties.forEach((p) => boundNames(p.type === "RestElement" ? p : p.value, out));
  return out;
}

/** Emplois d'un nom dans root : chemins [{ node, slot }], de l'emploi vers la racine. null si le nom est redéfini. */
function usesOf(name, root, own) {
  const uses = [];
  let shadowed = false;
  const walk = (path) => {
    const { node } = path[0];
    const declared = node.type === "VariableDeclarator" ? boundNames(node.id)
      : isFunction(node) ? [...node.params.flatMap((p) => boundNames(p)), ...(node.id ? [node.id] : [])]
      : node.type === "CatchClause" ? boundNames(node.param) : node.type === "ClassDeclaration" ? [node.id] : [];
    if (declared.some((d) => d.name === name && d !== own)) shadowed = true;
    for (const [slot, child] of children(node)) {
      const next = [{ node: child, slot }, ...path];
      if (child.type !== "Identifier") { walk(next); continue; }
      const label = (slot === "property" && node.type === "MemberExpression" && !node.computed) || (slot === "key" && (!node.computed || node.shorthand)) || slot === "label";
      if (child.name === name && child !== own && !label) uses.push(next);
    }
  };
  walk([{ node: root, slot: null }]);
  return shadowed ? null : uses;
}

const isNothing = (n) => (n.type === "Literal" && n.value === null) || (n.type === "Identifier" && n.name === "undefined") || (n.type === "UnaryExpression" && n.operator === "void");
const opposite = { present: "absent", absent: "present" };

/** present : si le test est vrai, la valeur existe. absent : s'il est faux, elle existe. */
function implies(test, same) {
  if (same(test)) return "present";
  switch (test.type) {
    case "ChainExpression": return implies(test.expression, same);
    case "MemberExpression": return test.optional && implies(test.object, same) === "present" ? "present" : null;
    case "CallExpression":
      if (test.arguments.length === 1 && same(test.arguments[0]) && (test.callee.name === "Boolean" || (test.callee.object?.name === "Array" && test.callee.property?.name === "isArray"))) return "present";
      return test.callee.type === "MemberExpression" ? implies(test.callee, same) : null;
    case "UnaryExpression": return test.operator === "!" ? opposite[implies(test.argument, same)] ?? null : null;
    case "LogicalExpression": {
      const sides = [implies(test.left, same), implies(test.right, same)];
      return test.operator === "&&" ? (sides.includes("present") ? "present" : null) : test.operator === "||" ? (sides.includes("absent") ? "absent" : null) : null;
    }
    case "BinaryExpression": {
      const type = (n) => n.type === "UnaryExpression" && n.operator === "typeof" && same(n.argument);
      const [value, other] = same(test.left) || type(test.left) || implies(test.left, same) ? [test.left, test.right] : [test.right, test.left];
      if (!same(value) && !type(value) && implies(value, same) !== "present") return null;
      const nothing = type(value) ? other.value === "undefined" : isNothing(other);
      if (!nothing && other.type !== "Literal") return null;
      if (/^={2,3}$/.test(test.operator)) return nothing ? "absent" : "present";
      if (/^!={1,2}$/.test(test.operator)) return nothing ? "present" : "absent";
      return /^[<>]=?$/.test(test.operator) ? "present" : null;
    }
    default: return null;
  }
}

const exits = (node) => /^(Return|Throw|Continue|Break)Statement$/.test(node?.type ?? "") || (node?.type === "BlockStatement" && exits(node.body.at(-1)));

/** Emploi d'une valeur : 1 sans danger, 0 affichée ou utilisée telle quelle, sinon la cible à qui elle est transmise. */
function place(path, same) {
  // Dans une branche où la valeur existe forcément.
  for (let i = 1; i < path.length; i++) {
    const { node } = path[i];
    const { node: child, slot } = path[i - 1];
    if (/^(If|Conditional)/.test(node.type) && slot !== "test") {
      const known = implies(node.test, same);
      if ((known === "present" && slot === "consequent") || (known === "absent" && slot === "alternate")) return 1;
    }
    if (node.type === "LogicalExpression" && slot === "right") {
      const known = implies(node.left, same);
      if ((known === "present" && node.operator === "&&") || (known === "absent" && node.operator === "||")) return 1;
    }
    if (node.type === "BlockStatement" || node.type === "Program") {
      for (const before of node.body) {
        if (before === child) break;
        if (before.type === "IfStatement" && !before.alternate && exits(before.consequent) && implies(before.test, same) === "absent") return 1;
      }
    }
  }
  for (let i = 1; i < path.length; i++) {
    const { node } = path[i];
    const { node: child, slot } = path[i - 1];
    switch (node.type) {
      case "ChainExpression": return 1;
      case "MemberExpression":
        if (slot === "object" && node.optional) return 1;
        return 0;
      case "UnaryExpression": return node.operator === "!" || node.operator === "typeof" ? 1 : 0;
      case "BinaryExpression": return /^([!=]==?|[<>]=?)$/.test(node.operator) ? 1 : 0;
      case "LogicalExpression":
        if (slot === "left") return 1;
        break; // la valeur continue vers le parent
      case "IfStatement": return slot === "test" ? 1 : 0;
      case "ConditionalExpression":
        if (slot === "test") return 1;
        break;
      case "ArrayExpression": {
        const call = path[i + 1]?.node; // dépendances d'un hook React : simple comparaison
        return call?.type === "CallExpression" && /^use[A-Z]/.test(call.callee.name ?? call.callee.property?.name ?? "") && call.arguments.length > 1 && call.arguments.at(-1) === node ? 1 : 0;
      }
      case "CallExpression": {
        if (slot !== "arguments") return 0;
        if (node.callee.name === "Boolean" || (node.callee.object?.name === "Array" && node.callee.property?.name === "isArray")) return 1;
        const to = receiver(node, node.arguments.findIndex((a) => a.start <= child.start && child.end <= a.end));
        return to ? { ...to, key: null } : 0;
      }
      case "Property": {
        let object = path[i + 1]?.node;
        let call = path[i + 2]?.node;
        let key = nameOf(node);
        if (call?.type === "Property" && path[i + 3]?.node.type === "ObjectExpression") { // fallback={{ tags }} : « fallback.tags »
          key = key === null || nameOf(call) === null ? null : `${nameOf(call)}.${key}`;
          object = path[i + 3].node;
          call = path[i + 4]?.node;
        }
        const to = object?.type === "ObjectExpression" && key !== null && call?.type === "CallExpression" && receiver(call, call.arguments.indexOf(object));
        return to ? { ...to, key } : 0;
      }
      default: return 0;
    }
  }
  return 0;
}

const combine = (places) => {
  if (places.includes(0)) return 0;
  const targets = places.filter((p) => p !== 1);
  return targets.length ? targets : 1;
};

/** État d'une variable déclarée par own, dans root. */
export function stateOf(own, root) {
  const uses = usesOf(own.name, root, own);
  if (!uses) return 0;
  const same = (n) => n.type === "Identifier" && n.name === own.name;
  return combine(uses.map((path) => place(path, same)));
}

/** { ...rest } dans les propriétés d'un composant : chaque champ y est transmis sous le même nom. */
function restState(own, root) {
  const uses = usesOf(own.name, root, own);
  if (!uses) return 0;
  return combine(uses.map((path) => {
    const [, spread, object, call] = path.map((x) => x.node);
    if (spread?.type !== "SpreadElement" || object?.type !== "ObjectExpression" || call?.type !== "CallExpression") return 0;
    const to = receiver(call, call.arguments.indexOf(object));
    return to ? { ...to, key: "*" } : 0;
  }));
}

function patternSpec(pattern, root) {
  const k = {};
  const m = {}; // propriété qui est elle-même un objet : ce qui est prévu pour ses champs
  let r = 1; // propriété que la fonction ne lit pas : son absence est sans effet
  for (const p of pattern.properties) {
    if (p.type === "RestElement") { r = p.argument.type === "Identifier" ? restState(p.argument, root) : 0; continue; }
    const key = nameOf(p);
    if (key === null) return null;
    k[key] = p.value.type === "AssignmentPattern" ? 1 : p.value.type === "Identifier" ? stateOf(p.value, root) : 0;
    const own = p.value.type === "AssignmentPattern" ? p.value.left : p.value;
    if (own.type === "Identifier") {
      const inside = paramSpec(own, root);
      if (inside.k && Object.values(inside.k).some(Boolean)) m[key] = { k: inside.k, r: inside.r };
    }
  }
  return { k, m, r };
}

function paramSpec(param, root) {
  const inner = param.type === "AssignmentPattern" ? param.left : param;
  if (inner.type === "ObjectPattern") return patternSpec(inner, root);
  if (inner.type !== "Identifier") return null;
  const spec = { n: inner.name, s: param === inner ? stateOf(inner, root) : 1, k: {}, r: 1 };
  const uses = usesOf(inner.name, root, inner);
  if (!uses) return { n: inner.name, s: 0 };
  const members = Object.create(null); // sans prototype : un champ peut s'appeler toString ou constructor
  const note = (key, state) => { (members[key] ??= []).push(...(Array.isArray(state) ? state : [state])); };
  const rest = [];
  for (const path of uses) {
    const { node: parent } = path[1];
    if (parent.type === "MemberExpression" && path[0].slot === "object" && (!parent.computed || typeof parent.property.value === "string")) {
      const key = parent.computed ? parent.property.value : parent.property.name;
      const same = (n) => n.type === "MemberExpression" && n.object.type === "Identifier" && n.object.name === inner.name && (n.computed ? n.property.value : n.property.name) === key;
      // props?.note : la chaîne optionnelle porte sur props, pas sur note.
      const chain = path[2]?.node.type === "ChainExpression" ? [{ node: parent, slot: path[2].slot }, ...path.slice(3)] : path.slice(1);
      note(key, place(chain, (n) => same(n) || (n.type === "ChainExpression" && same(n.expression))));
    } else if (parent.type === "VariableDeclarator" && path[0].slot === "init" && parent.id.type === "ObjectPattern") {
      const inside = patternSpec(parent.id, root);
      if (!inside) return { n: spec.n, s: spec.s };
      for (const [key, state] of Object.entries(inside.k)) note(key, state);
      rest.push(...(Array.isArray(inside.r) ? inside.r : [inside.r]));
    } else if (parent.type === "SpreadElement" && path[2]?.node.type === "ObjectExpression") {
      const call = path[3]?.node;
      const to = call?.type === "CallExpression" && receiver(call, call.arguments.indexOf(path[2].node));
      rest.push(to ? { ...to, key: "*" } : 0);
    } else rest.push(0);
  }
  spec.r = combine(rest);
  // L'objet entier part aussi ailleurs : ce qu'on y fait du champ compte autant.
  for (const [key, states] of Object.entries(members)) spec.k[key] = combine([...states, ...rest.map((t) => (t?.key === "*" ? { ...t, key } : t))]);
  return spec;
}

const fieldsOf = (k) => `{ ${Object.entries(k).map(([key, state]) => `${JSON.stringify(key)}: ${literal(state)}`).join(", ")} }`;
const literal = (state) => (Array.isArray(state) ? `[${state.map((t) => `[() => ${t.fn}, ${t.at}, ${JSON.stringify(t.key)}]`).join(", ")}]` : String(state));

/** Ce qu'une fonction prévoit pour chacun de ses paramètres, en code JavaScript. null : rien d'utile à dire. */
export function describe(fn) {
  const specs = fn.params.map((p) => paramSpec(p, fn));
  const useful = (x) => x && (x.s || x.r || Object.values(x.k ?? {}).some(Boolean));
  if (!specs.some(useful)) return null;
  return `[${specs.map((x) => (!x ? "null" : `{ ${[
    x.n && `n: ${JSON.stringify(x.n)}`, x.s !== undefined && `s: ${literal(x.s)}`,
    x.k && `k: ${fieldsOf(x.k)}`, x.m && Object.keys(x.m).length && `m: { ${Object.entries(x.m).map(([key, y]) => `${JSON.stringify(key)}: { k: ${fieldsOf(y.k)}, r: ${literal(y.r)} }`).join(", ")} }`, x.r !== undefined && `r: ${literal(x.r)}`,
  ].filter(Boolean).join(", ")} }`)).join(", ")}]`;
}

/** Fonction déclarée par « const X = … », y compris dans memo() ou forwardRef(). */
export function functionIn(init, depth = 0) {
  if (!init || depth > 4) return null;
  if (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression") return init;
  if (init.type === "AssignmentExpression") return functionIn(init.right, depth + 1);
  if (init.type === "CallExpression" && /^(_s\d*|memo|forwardRef|observer)$/.test(init.callee.name ?? init.callee.property?.name ?? "")) return functionIn(init.arguments[0], depth + 1);
  return null;
}
