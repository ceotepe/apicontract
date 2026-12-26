import { parse } from "acorn";
import MagicString from "magic-string";
import { describe, functionIn, receiver, stateOf } from "./flow.js";
import { HEADER } from "./runtime.js";

const COERCE = new Set(["Number", "String", "Boolean", "parseInt", "parseFloat"]);
const COMPARE = new Set(["===", "!==", "==", "!=", "<", ">", "<=", ">="]);
const ARITH = new Set(["*", "/", "%", "-"]);
const EQUAL = new Set(["===", "!==", "==", "!="]);
const NUMERIC = new Set(["Number", "parseFloat", "parseInt"]);
const isConstant = (n) => n?.type === "Literal" && ["string", "number"].includes(typeof n.value);
// Colonne de tableau (MUI DataGrid, TanStack, Ant Design, Recharts) : la bibliothèque lit le champ à la place du code.
const COLUMN_KEYS = new Set(["field", "accessorKey", "dataIndex", "dataKey"]);
const COMPUTED_COLUMN = new Set(["valueGetter", "getActions", "accessorFn"]);
const RENDERERS = new Set(["renderCell", "cell", "render"]);
const PREDICATES = new Set(["some", "every", "filter", "find", "findIndex", "findLast"]);
const isJsx = (n) => n?.type === "CallExpression" && /^_*(jsxs?(DEV)?|createElement|cloneElement)\d*$/.test(n.callee.name ?? n.callee.property?.name ?? "");
const isFunction = (n) => /Function/.test(n.type);

const children = (node) => Object.entries(node).flatMap(([key, v]) =>
  (key === "type" ? [] : Array.isArray(v) ? v.filter((x) => x?.type).map((x) => [key, x]) : v?.type ? [[key, v]] : []));

const suspends = (node) => node.type === "AwaitExpression" || node.type === "YieldExpression" || children(node).some(([, c]) => !isFunction(c) && suspends(c));

const keyOf = (m) => (!m.computed ? m.property.name : m.property.type === "Literal" ? String(m.property.value) : "*");

const isArrayTest = (n) => n.callee.object?.name === "Array" && n.callee.property?.name === "isArray" && n.arguments.length === 1;
const NAN_TEST = new Set(["isNaN", "isFinite"]);
/** (a / b) * 100 || 0 : le NaN d'un champ absent est remplacé. « ?? » ne le remplacerait pas. */
const inCalculation = (node) => (node.type === "BinaryExpression" && ARITH.has(node.operator) ? [node.left, node.right].flatMap((n) => (n.type === "BinaryExpression" ? inCalculation(n) : guardedNames(n))) : []);

/** Noms des champs dont l'absence est prévue par l'expression. leaf : le dernier champ est lui aussi gardé. */
export function guardedNames(node, leaf = true) {
  switch (node?.type) {
    case "ChainExpression": return guardedNames(node.expression, leaf);
    case "MemberExpression": return [...(leaf ? [keyOf(node)] : []), ...guardedNames(node.object, node.optional)];
    case "CallExpression":
      if (leaf && node.callee.type === "Identifier" && COERCE.has(node.callee.name)) return node.arguments.flatMap((a) => guardedNames(a));
      if (leaf && isArrayTest(node)) return guardedNames(node.arguments[0]);
      return node.callee.type === "MemberExpression" ? guardedNames(node.callee, node.optional) : [];
    case "LogicalExpression": return [...guardedNames(node.left, leaf), ...guardedNames(node.right, leaf)];
    case "UnaryExpression": return node.operator === "!" || node.operator === "typeof" ? guardedNames(node.argument) : [];
    case "BinaryExpression": return COMPARE.has(node.operator) ? [...guardedNames(node.left), ...guardedNames(node.right)] : [];
    default: return [];
  }
}

/** Instrumente un module JavaScript (JSX et TypeScript déjà compilés). Renvoie null si rien n'est à faire. */
export function instrument(code, { file = "" } = {}) {
  const ast = parse(code, { ecmaVersion: "latest", sourceType: "module", allowHashBang: true });
  const s = new MagicString(code);
  let edits = 0;
  // Un parent est traité avant ses enfants : son préfixe reste devant, son suffixe derrière.
  const wrap = (node, before, after) => { s.appendRight(node.start, before); s.prependLeft(node.end, after); edits++; };
  const guard = (node, names) => {
    const unique = [...new Set(names)];
    if (unique.length && !suspends(node)) wrap(node, `__apc.u(__apc.g(${JSON.stringify(unique)}), `, ")");
  };
  // Valeur comparée à des constantes du code : une simple différence d'écriture sera signalée.
  const compared = (node, constants, loose = false) => {
    const known = constants.filter(isConstant).map((n) => n.value);
    if (known.length && node.type !== "Literal" && !(node.type === "UnaryExpression" && node.operator === "typeof")) wrap(node, "__apc.w(", `, ${JSON.stringify(known)}${loose ? ", true" : ""})`);
  };
  const axiosNames = ast.body.filter((n) => n.type === "ImportDeclaration" && n.source.value === "axios")
    .flatMap((n) => n.specifiers.filter((x) => x.type === "ImportDefaultSpecifier" || x.imported?.name === "default").map((x) => x.local.name));

  const columns = {};
  const column = (node, parent) => {
    // <Champ field="nom" /> est une propriété de composant, pas une colonne. dataKey, lui, s'écrit ainsi (Recharts).
    const jsx = isJsx(parent);
    const props = node.properties.filter((p) => p.type === "Property" && !p.computed);
    const nameOf = (p) => p.key.name ?? String(p.key.value);
    const field = props.find((p) => COLUMN_KEYS.has(nameOf(p)) && !(jsx && nameOf(p) === "field") && typeof p.value.value === "string" && /^[A-Za-z_]\w*$/.test(p.value.value));
    if (!field || props.some((p) => COMPUTED_COLUMN.has(nameOf(p)) || (nameOf(p) === "type" && p.value.value === "actions"))) return;
    const renderer = props.find((p) => RENDERERS.has(nameOf(p)));
    // Un rendu maison lit lui-même la ligne, sauf s'il part de la valeur de la colonne.
    if (renderer && !/\.value\b|getValue\(|\{[^}]*\bvalue\b[^}]*\}\s*\)?\s*=>/.test(code.slice(renderer.start, renderer.end))) return;
    const before = code.slice(0, field.start).split("\n");
    columns[field.value.value] = `${file}:${before.length}:${before.at(-1).length + 1}`;
  };

  // Fonctions décrites au moteur : ce qu'elles prévoient pour leurs paramètres (voir flow.js).
  const register = (name, fn, at) => {
    const spec = fn?.params.length ? describe(fn) : null;
    if (!spec) return;
    const call = `; __apc.z(${name}, ${spec});`;
    if (at === null) s.append(`\n${call}`); else s.appendRight(at, call);
    edits++;
  };
  const declarations = (node, top) => {
    let start = node.type === "BlockStatement" ? node.start + 1 : 0;
    for (const x of node.body) if (x.directive) start = x.end;
    for (const statement of node.body) {
      const x = /^Export/.test(statement.type) && statement.declaration ? statement.declaration : statement;
      if (x.type === "FunctionDeclaration" && x.id) register(x.id.name, x, top ? null : start);
      if (x.type === "VariableDeclaration") for (const d of x.declarations) if (d.id.type === "Identifier") register(d.id.name, functionIn(d.init), top ? null : statement.end);
    }
  };
  // Champ transmis tel quel : on note le destinataire, dont dépend la gravité de l'absence.
  const forwarded = (node, to) => {
    const value = node.type === "ChainExpression" ? node.expression : node;
    if (value.type === "ConditionalExpression") { forwarded(value.consequent, to); forwarded(value.alternate, to); }
    else if (value.type === "MemberExpression" && !value.computed && !suspends(node)) wrap(node, `__apc.u(__apc.v(${to}, ${JSON.stringify(value.property.name)}), `, ")");
  };
  const fields = (object, to) => {
    for (const p of object.properties) if (p.type === "Property" && !p.computed && p.kind === "init") forwarded(p.value, `${to}, ${JSON.stringify(p.key.name ?? String(p.key.value))}`);
  };
  // { ...prepare(x) } : l'objet préparé par la fonction rejoint ce destinataire.
  const spreads = (object, to) => {
    for (const p of object.properties) {
      const call = p.type === "SpreadElement" && p.argument;
      if (call?.type === "CallExpression" && call.callee.type === "Identifier" && !suspends(call)) wrap(call, `__apc.y(__apc.x(${call.callee.name}), `, `, ${to})`);
    }
  };
  const returned = (node, name) => { if (name && node?.type === "ObjectExpression") { fields(node, `${name}, "ret"`); spreads(node, `${name}, "ret"`); } };
  // { ...user, x: 1 } : la copie reste suivie. Pas les propriétés d'un composant : <Fiche {...user} />.
  const copied = (node, sources) => {
    if (!sources.length || suspends(node)) return;
    wrap(node, "__apc.m(__apc.l(), ", ")");
    for (const x of sources) wrap(x, "__apc.e(", ")");
  };
  // const { id, ...reste } = user
  let rests = 0;
  const restOf = ({ id, init }) => {
    const rest = id.type === "ObjectPattern" && id.properties.at(-1);
    if (!init || rest?.type !== "RestElement" || rest.argument.type !== "Identifier" || suspends(init) || suspends(id)) return;
    const removed = id.properties.slice(0, -1).filter((p) => !p.computed).map((p) => p.key.name ?? String(p.key.value));
    const copy = `__apc_rest${rests++}`;
    s.overwrite(rest.argument.start, rest.argument.end, copy);
    wrap(init, "(__apc.l(), __apc.e(", "))");
    s.appendLeft(init.end, `, ${rest.argument.name} = __apc.r(${JSON.stringify(removed)}, ${copy})`);
  };
  const names = new Map(); // fonction → nom sous lequel elle est appelée

  const visit = (node, parent, slot, block, fn) => {
    if (node.type === "FunctionDeclaration" && node.id) names.set(node, node.id.name);
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier" && functionIn(node.init) === node.init) names.set(node.init, node.id.name);
    if (isFunction(node)) { fn = node; if (node.type === "ArrowFunctionExpression" && node.expression) returned(node.body, names.get(node)); }
    if (node.type === "Program" || node.type === "BlockStatement") { declarations(node, node.type === "Program"); block = node.type === "Program" ? null : node; }
    switch (node.type) {
      case "ObjectExpression":
        column(node, parent);
        if (!isJsx(parent)) copied(node, node.properties.filter((p) => p.type === "SpreadElement").map((p) => p.argument));
        break;
      case "VariableDeclaration": if (!/^For/.test(parent?.type)) node.declarations.forEach(restOf); break;
      case "ReturnStatement": returned(node.argument, names.get(fn)); break;
      case "ImportDeclaration": return;
      case "CatchClause":
        if (!node.param) s.appendLeft(node.body.start, "(__apcError) ");
        if (!node.param || node.param.type === "Identifier") { s.appendLeft(node.body.start + 1, ` __apc.c(${node.param?.name ?? "__apcError"});`); edits++; }
        break;
      case "LogicalExpression": guard(node.left, [...guardedNames(node.left), ...(node.operator === "||" ? inCalculation(node.left) : [])]); break;
      case "AssignmentPattern": { // function image(variante, produit = variante.produit) { … produit?.photo … }
        const value = node.right.type === "ChainExpression" ? node.right.expression : node.right;
        if (slot === "params" && node.left.type === "Identifier" && value.type === "MemberExpression" && !value.computed && stateOf(node.left, parent) === 1) guard(node.right, [value.property.name]);
        break;
      }
      case "IfStatement": case "ConditionalExpression": guard(node.test, guardedNames(node.test)); break;
      case "UnaryExpression": if (node.operator === "!" || node.operator === "typeof") guard(node.argument, guardedNames(node.argument)); break;
      case "ChainExpression":
        if (!(slot === "callee" || slot === "tag" || parent.operator === "delete")) guard(node, guardedNames(node, false));
        break;
      case "VariableDeclarator":
        if (node.id.type === "ObjectPattern" && node.init) {
          const planned = node.id.properties.filter((p) => !p.computed && (p.value?.type === "AssignmentPattern" || (block && p.value?.type === "Identifier" && stateOf(p.value, block) === 1))).map((p) => p.key.name ?? String(p.key.value));
          if (planned.length) wrap(node.init, `__apc.s(${JSON.stringify(planned)}, `, ")");
        } else if (block && node.id.type === "Identifier" && node.init) {
          // const note = commande.note; … note || "-"
          const value = node.init.type === "ChainExpression" ? node.init.expression : node.init;
          if (value.type === "MemberExpression" && !value.computed && stateOf(node.id, block) === 1) guard(node.init, [value.property.name]);
        }
        break;
      case "BinaryExpression":
        if (COMPARE.has(node.operator)) {
          guard(node, guardedNames(node));
          if (EQUAL.has(node.operator)) {
            compared(node.left, [node.right], node.operator.length === 2);
            compared(node.right, [node.left], node.operator.length === 2);
          }
        }
        else if (ARITH.has(node.operator) && !(node.left.type === "Literal" && node.right.type === "Literal")) {
          const gap = code.slice(node.left.end, node.right.start).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => " ".repeat(c.length));
          const at = node.left.end + gap.indexOf(node.operator);
          wrap(node, `__apc.b(${JSON.stringify(node.operator)}, `, ")");
          s.overwrite(at, at + node.operator.length, ",");
        }
        break;
      case "SwitchStatement": compared(node.discriminant, node.cases.map((c) => c.test)); break;
      case "MemberExpression":
        // DICTIONNAIRE[valeur] : l'objet est un simple nom, le citer deux fois est sans effet.
        if (node.computed && node.object.type === "Identifier" && !isConstant(node.property) && !(slot === "left" && /^(Assignment|For)/.test(parent.type)) && parent.type !== "UpdateExpression" && parent.operator !== "delete" && !suspends(node.property)) {
          wrap(node.property, `__apc.o(${node.object.name}, `, ")");
        }
        break;
      case "CallExpression": {
        const { callee, arguments: args } = node;
        args.forEach((arg, i) => {
          const to = arg.type !== "SpreadElement" && receiver(node, i);
          if (!to || NUMERIC.has(to.fn) || COERCE.has(to.fn)) return;
          if (arg.type === "ObjectExpression") { fields(arg, `${to.fn}, ${to.at}`); spreads(arg, `${to.fn}, ${to.at}`); } else forwarded(arg, `${to.fn}, ${to.at}, null`);
        });
        const checked = (parent.type === "CallExpression" && slot === "arguments" && NAN_TEST.has(parent.callee.name ?? parent.callee.property?.name));
        if (callee.type === "Identifier" && NUMERIC.has(callee.name) && !checked && args[0] && args[0].type !== "SpreadElement") wrap(args[0], `__apc.q("${callee.name}", `, ")");
        if (callee.type === "MemberExpression" && callee.object.type === "ArrayExpression" && !callee.computed && callee.property.name === "includes" && args.length === 1 && args[0].type !== "SpreadElement") compared(args[0], callee.object.elements);
        if (callee.type !== "MemberExpression" || callee.computed) break;
        if (callee.object.name === "Object" && callee.property.name === "assign" && args[0]?.type === "ObjectExpression" && args.every((x) => x.type !== "SpreadElement")) copied(node, args.slice(1));
        // [a.ville, a.pays].filter(Boolean) : les champs absents sont retirés.
        if (callee.object.type === "ArrayExpression" && callee.property.name === "filter" && args[0]?.name === "Boolean") guard(callee.object, callee.object.elements.flatMap((e) => (e ? guardedNames(e) : [])));
        // Le résultat de ces fonctions est un test, comme dans un if.
        if (PREDICATES.has(callee.property.name) && args[0]?.type === "ArrowFunctionExpression" && args[0].expression) guard(args[0].body, guardedNames(args[0].body));
        if (callee.property.name === "catch" && args.length === 1 && args[0].type !== "SpreadElement") wrap(args[0], "__apc.k(", ")");
        if (callee.property.name === "create" && axiosNames.includes(callee.object.name)) wrap(node, "__apc.a(", ")");
        break;
      }
      default:
    }
    for (const [key, child] of children(node)) visit(child, node, key, block, fn);
  };
  visit(ast, null, null, null, null);

  for (const name of axiosNames) { s.append(`\n__apc.a(${name});`); edits++; }
  if (Object.keys(columns).length) { s.append(`\n__apc.f(${JSON.stringify(columns)});`); edits++; }
  if (!edits) return null;
  s.prepend(HEADER); // même ligne : les numéros de ligne ne bougent pas
  return { code: s.toString(), map: s.generateMap({ hires: true }) };
}
