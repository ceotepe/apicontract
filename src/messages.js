/** Textes du rapport. L'anglais est la langue par défaut ; les deux langues doivent avoir les mêmes clés (un test le vérifie). */
const en = {
  title: "API and front-end mismatches",
  observed: (n) => `${n} route${n === 1 ? "" : "s"} observed`,
  reload: "Reload the page to refresh.",
  probable: "Probable problems", toCheck: "To check", none: "None.", routes: "Observed routes", colon: ":", sep: "; ",
  changes: "Contract changes in fields the front end reads",
  readTag: "[read by the front end]",
  otherChanges: (n) => `${n} more in fields the front end doesn't read`,
  showAll: "use --all to see them",
  response: "(response)",
  "missing-field": "Missing field", "list-expected": "List expected", "null-value": "Null value", "wrong-type": "Wrong type",
  "invalid-calculation": "Invalid calculation", "missing-route": "Route doesn't exist", "request-mismatch": "Request mismatch",
  "sensitive-data": "Sensitive data", "value-mismatch": "Value mismatch", "object-coerced": "Object misused",
  "field-removed": "Field no longer sent", "type-changed": "Type changed", "now-nullable": "Can now be null", "always-null": "Always null",
  hash: "hashed password sent to the browser",
  secret: "password or secret sent to the browser",
  jwt: "signed token (JWT) sent to the browser: if it is a login token, it lets anyone act as its owner",
  unreadToken: "token or key sent, but never read by the front end",
  objectForList: "a list is expected, but the API sends an object",
  throws: "causes an exception",
  twin: (name) => `the API sends "${name}", which the front end never reads`,
  unguarded: "read without handling its absence",
  guardedElsewhere: "its absence is handled by the function that receives it",
  guarded: "its absence is handled by the code",
  sameValue: (v) => `the front end expects "${v}", but the API sends the same value written differently`,
  otherType: (v, type) => `the front end compares it with ${v}, but the API sends a ${type}`,
  noRoute: "the API has no route for this method and path",
  sentRead: (sent, want) => `the front end sends "${sent}", but the API reads "${want}"`,
  unread: (names, wanted) => `sent but never read by the API: ${names}${wanted ? `; read but not sent: ${wanted}` : ""}`,
  coerced: "is an object, but is used as text or a number",
  child: "is an object, and React can't display it",
  isNull: "is null, but the front end reads a field inside it",
  badCall: (type, method) => `is of type ${type}, but the front end calls .${method}()`,
  notNumeric: "is non-numeric text, so the calculation gives NaN",
  was: (types) => `was ${types}`,
  nullOnly: (types) => `was ${types}, only null this time`,
  maybeNull: (types) => `${types} → may be null`,
  noPackage: (dir) => `No package.json in ${dir}`,
  localOnly: "Refused: only a local API can be watched.",
  unreadable: (file) => `Unreadable file: ${file}\nDelete it, then run "apicontract watch" again.`,
  badPort: (port) => `--port: ${port} is not a port number`,
  busyPort: (port) => `Port ${port} is already in use: stop the program using it, or choose another one with --port.`,
  skipped: (paths) => `Not forwarded, because the target is not local: ${paths}`,
  noVite: (dir) => `Vite not found in ${dir}: install the front end's dependencies first.`,
  noSession: 'Nothing observed yet: run "apicontract watch" first.',
  noContract: 'No contract yet: run "apicontract save" first.',
  saved: (n, file) => `Contract saved: ${n} route${n === 1 ? "" : "s"}, ${file}`,
  relayed: (api, report) => `API forwarded to: ${api}\nReport: ${report}`,
  help: `apicontract <command> <front-end folder> [options]

  watch    runs the front end under observation, without changing its files
  report   prints the mismatches found (--html FILE for a page)
  save     saves the contract, or adds to an existing one (--replace to start over)
  check    compares the session with the contract; exits with 1 on a probable problem or a change the front end reads

Options
  --port 3031                      port of the watching server
  --api http://localhost:3000      local API to forward to (default: the target in the front end's Vite config)
  --origin http://localhost:5173   origin the API already accepts (default: the front end's usual address)
  --proxy /api,/socket.io          forwarded paths (default: those in the front end's Vite config)
  --host-env VITE_HOST_API         front-end variable holding the API address (emptied so requests go through the proxy)
  --all                            also show changes in fields the front end doesn't read
  --fresh                          forget previous sessions
  --name NAME                      name of the data folder (default: front-end folder)
  --data DIR                       where sessions and contracts are stored
  --lang en|fr                     language of the messages`,
};

const fr = {
  title: "Écarts entre l'API et le front",
  observed: (n) => `${n} route(s) observée(s)`,
  reload: "Recharge la page pour actualiser.",
  probable: "Problèmes probables", toCheck: "À vérifier", none: "Aucun.", routes: "Routes observées", colon: " :", sep: " ; ",
  changes: "Changements par rapport au contrat, sur des champs lus par le front",
  readTag: "[lu par le front]",
  otherChanges: (n) => `${n} autre(s) sur des champs que le front ne lit pas`,
  showAll: "--all pour les voir",
  response: "(réponse)",
  "missing-field": "Champ absent", "list-expected": "Liste attendue", "null-value": "Valeur nulle", "wrong-type": "Mauvais type",
  "invalid-calculation": "Calcul invalide", "missing-route": "Route inexistante", "request-mismatch": "Requête différente",
  "sensitive-data": "Donnée sensible", "value-mismatch": "Valeur différente", "object-coerced": "Objet mal utilisé",
  "field-removed": "Champ disparu", "type-changed": "Type changé", "now-nullable": "Peut maintenant être null", "always-null": "Toujours null",
  hash: "mot de passe haché envoyé au navigateur",
  secret: "mot de passe ou secret envoyé au navigateur",
  jwt: "jeton signé (JWT) envoyé au navigateur : si c'est un jeton de connexion, il permet d'agir à la place de son propriétaire",
  unreadToken: "jeton ou clé envoyé, que le front ne lit pas",
  objectForList: "une liste est attendue, l'API envoie un objet",
  throws: "provoque une exception",
  twin: (name) => `l'API envoie « ${name} », que le front ne lit pas`,
  unguarded: "lu sans prévoir son absence",
  guardedElsewhere: "son absence est prévue par la fonction qui le reçoit",
  guarded: "son absence est prévue par le code",
  sameValue: (v) => `le front attend « ${v} », l'API envoie la même valeur écrite autrement`,
  otherType: (v, type) => `le front compare avec ${v}, l'API envoie un ${type === "string" ? "texte" : "nombre"}`,
  noRoute: "l'API n'a aucune route pour cette méthode et ce chemin",
  sentRead: (sent, want) => `le front envoie « ${sent} », l'API lit « ${want} »`,
  unread: (names, wanted) => `envoyé mais jamais lu par l'API : ${names}${wanted ? ` ; lu mais non envoyé : ${wanted}` : ""}`,
  coerced: "est un objet, utilisé comme un texte ou un nombre",
  child: "est un objet, et React ne peut pas l'afficher",
  isNull: "vaut null, et le front lit un champ à l'intérieur",
  badCall: (type, method) => `est de type ${type}, et le front appelle .${method}()`,
  notNumeric: "est un texte non numérique, et le calcul donne NaN",
  was: (types) => `était ${types}`,
  nullOnly: (types) => `était ${types}, seulement null cette fois`,
  maybeNull: (types) => `${types} → null possible`,
  noPackage: (dir) => `Pas de package.json dans ${dir}`,
  localOnly: "Refus : l'observation ne se branche que sur une API locale.",
  unreadable: (file) => `Fichier illisible : ${file}\nSupprime-le, puis relance « apicontract watch ».`,
  badPort: (port) => `--port : ${port} n'est pas un numéro de port`,
  busyPort: (port) => `Le port ${port} est déjà utilisé : arrête le programme qui l'occupe, ou choisis-en un autre avec --port.`,
  skipped: (paths) => `Non relayé, car la cible n'est pas locale : ${paths}`,
  noVite: (dir) => `Vite introuvable dans ${dir} : installe d'abord les dépendances du front.`,
  noSession: "Aucune session observée : lance d'abord « apicontract watch ».",
  noContract: "Aucun contrat : lance d'abord « apicontract save ».",
  saved: (n, file) => `Contrat enregistré : ${n} route(s), ${file}`,
  relayed: (api, report) => `API relayée : ${api}\nRapport : ${report}`,
  help: `apicontract <commande> <dossier du front> [options]

  watch    lance le front avec l'observation, sans modifier ses fichiers
  report   affiche les écarts trouvés (--html FICHIER pour une page)
  save     enregistre le contrat, ou le complète s'il existe (--replace pour repartir de zéro)
  check    compare la session au contrat ; code 1 si un écart probable ou un changement lu par le front

Options
  --port 3031                      port du serveur d'observation
  --api http://localhost:3000      API locale vers laquelle relayer (défaut : la cible dans la configuration Vite du front)
  --origin http://localhost:5173   origine déjà acceptée par l'API (défaut : l'adresse habituelle du front)
  --proxy /api,/socket.io          chemins relayés (défaut : ceux de la configuration Vite du front)
  --host-env VITE_HOST_API         variable du front contenant l'adresse de l'API (vidée pour passer par le relais)
  --all                            montre aussi les changements sur des champs que le front ne lit pas
  --fresh                          oublie les sessions précédentes
  --name NOM                       nom du dossier de données (défaut : dossier du front)
  --data DOSSIER                   où ranger les sessions et les contrats
  --lang en|fr                     langue des messages`,
};

export const languages = { en, fr };
export const messages = (lang = "en") => languages[lang] ?? en;
