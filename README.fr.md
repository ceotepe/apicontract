# APIContract

[English](README.md) · **Français**

**Trouve les écarts entre ce que ton API envoie et ce que ton front lit.**
Sans types, sans OpenAPI, sans modifier ton code : tu utilises ton application, l'outil observe.

L'API envoie `full_name`, l'écran lit `fullName` : aucune erreur, juste « undefined » à l'écran. APIContract montre le champ, la route et la ligne.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ceotepe/apicontract/main/docs/images/overview-fr-dark.png">
  <img src="https://raw.githubusercontent.com/ceotepe/apicontract/main/docs/images/overview-fr-light.png" alt="À gauche, une boutique d'exemple affiche NaN, undefined et un mauvais statut. À droite, le champ, la route et la ligne en cause pour chaque problème.">
</picture>

[Voir la page complète du rapport](docs/images/report.png)

> **Pour le développement et les tests uniquement, jamais en production.** Projet jeune (0.1), éprouvé sur une vraie application et essayé sur quatre applications open source.

## Ce qu'il détecte

- **Champ absent ou renommé** : `price` lu, `unitPrice` envoyé
- **Valeur écrite autrement** : `"paid"` attendu, `"PAID"` reçu
- **Calcul qui donne NaN**, objet affiché comme un texte, liste attendue mais objet reçu
- **Route inexistante**, même si l'erreur est avalée par un `catch`
- **Champ envoyé par un formulaire mais jamais lu par l'API**
- **Mot de passe, empreinte ou jeton de session** envoyé au navigateur
- **Changement de l'API** depuis le dernier contrat enregistré

## Essayer en 2 minutes

Il faut Node 22.15 ou plus récent.

```bash
git clone https://github.com/ceotepe/apicontract.git
cd apicontract && npm install
cd examples/shop && npm install
```

Dans un premier terminal, l'API d'exemple :

```bash
npm run api
```

Dans un second, le front observé :

```bash
npm run watch
```

Ouvre `http://localhost:3031`, clique sur **Save**, puis ouvre `http://localhost:3031/__apicontract`. Les cinq problèmes placés exprès y sont.

## Sur ton projet

Il faut Node 22.15 ou plus récent, un front React servi par Vite, avec axios ou `fetch`, et une API locale. Dans le dossier de ton front :

```bash
npm install --save-dev @ceo_tepe/apicontract
```

Lance ton API, puis :

```bash
npx apicontract watch . --api http://localhost:8800 --lang fr
```

Les messages sont en anglais par défaut ; `--lang fr` les affiche en français.

1. Parcours tes écrans sur `http://localhost:3031`.
2. Lis le rapport sur `http://localhost:3031/__apicontract`.

`--api` est facultatif si ta configuration Vite relaie déjà `/api` vers une adresse locale : APIContract suit les mêmes règles (`server.proxy`). Si ton front appelle l'API avec une adresse complète, indique la variable qui la contient avec `--host-env` (`VITE_HOST_API` par défaut). Si ton API n'accepte que certaines origines, indique l'une d'elles avec `--origin`. `--help` donne toutes les options.

> **Attention :** tout est transmis à ton API, y compris les écritures. Utilise une base de développement. Seule une API locale est acceptée.

### Observer aussi l'API Express (facultatif)

Pour repérer les champs envoyés mais jamais lus, sans modifier le code de l'API. Installe le paquet de la même façon dans le dossier de l'API, puis lance-la ainsi :

```bash
node --import @ceo_tepe/apicontract/register server.js
```

Les constats rejoignent le même rapport. Si `watch` n'est pas sur le port 3031, indique son adresse dans `APICONTRACT_URL`. Ignoré si `NODE_ENV=production`.

## Surveiller les changements de l'API

```bash
npx apicontract save . --lang fr
```

`save` enregistre le contrat : les champs reçus, leurs types, et ceux que ton front lit. Après un changement de l'API, relance `watch` avec `--fresh`, parcours les écrans, puis :

```bash
npx apicontract check . --lang fr
```

Le code de sortie est 1 si un champ lu par le front a changé ou s'il y a un problème probable.

![check signale un champ disparu](docs/images/check.png)

**C'est l'usage le plus efficace** : dans nos simulations, `watch` seul signale 75 % des pannes visibles, et 97 % avec un contrat.
Pour obtenir le résultat ci-dessus dans l'exemple : `npm run save`, relance l'API avec `SHOP_V2=1 npm run api` et le front avec `npm run watch -- --fresh`, ouvre la page, puis `npm run check`.

## Lire le rapport

| Niveau | Sens |
|---|---|
| **Problème probable** (*Probable problems*) | à corriger en premier : champ lu sans précaution, NaN, route inexistante, donnée sensible… |
| **À vérifier** (*To check*) | absence prévue par le code (`??`, `?.`, `if`), ou champ jamais lu : souvent normal, parfois un oubli |

Pour ignorer une alerte, crée `.apicontract/<nom>/ignore.json` : `["GET /api/x", "GET /api/x champ.absent"]`, puis relance `watch`.

## Tes données

Tout reste sur ta machine, dans le dossier `.apicontract/` là où tu lances la commande (`--data` permet de le changer ; une copie clonée de ce dépôt utilise `reports/`). Il contient des routes, des noms et des types de champs, **jamais les valeurs reçues** (un test le vérifie). Les constantes écrites dans ton code, comme `"PAID"`, peuvent y figurer.

Ce dossier décrit ton application : ajoute `.apicontract/` à `.gitignore` si ton dépôt est public. Dans un dépôt privé, tu peux suivre `contract.json` pour partager le contrat avec ton équipe.

## Comment ça marche

```mermaid
flowchart LR
    B["Ton application<br/>dans le navigateur"] <--> W["apicontract watch<br/>serveur Vite observé"]
    W <--> A["Ton API"]
    B -- "champs lus" --> R["Rapport"]
    A -. "champs jamais lus" .-> R
    R --> C["Contrat<br/>save / check"]
```

`watch` lance un second serveur Vite. Chaque réponse JSON est enveloppée dans un `Proxy` qui note les champs lus, et le code servi est annoté en mémoire pour savoir si une absence est prévue. Aucun fichier n'est modifié.

<details>
<summary>Rôle des fichiers</summary>

| Fichier | Rôle |
|---|---|
| `src/observe.js` | enveloppe une réponse JSON pour noter les lectures |
| `src/instrument.js`, `src/runtime.js` | ajoutent au code servi le repérage des gardes, des `catch` et des calculs |
| `src/flow.js` | suit un champ transmis à une fonction ou à un composant : son absence y est-elle prévue ? |
| `src/front.js`, `src/api.js` | branchements axios, fetch et Express |
| `src/server.js` | suit les copies du corps de la requête dans le code de l'API |
| `src/analyze.js` | niveaux et regroupement par cause |
| `src/contract.js`, `src/report.js` | contrat, rapport texte et HTML |
| `src/messages.js` | textes en anglais et en français |
| `src/vite.js`, `bin/apicontract.js` | serveur d'observation et commande |

</details>

<details>
<summary>Dans un test, sans Vite</summary>

```js
import { watch } from "@ceo_tepe/apicontract";
const front = watch(); // watch({ fetch: true }) pour observer aussi fetch
front.axios(axiosInstance);
front.report();
front.uninstall();
```

Sans annotation du code, il y a plus de fausses alertes.

</details>

## Résultats

| Mesure | Résultat |
|---|---|
| Jeu de contrôle figé (19 cas) | 8 écarts sur 8, 0 fausse alerte |
| Pannes simulées sur de petits écrans (734 visibles) | 75 % sans contrat, 97 % avec |
| Vraie application, 105 écrans | 13 alertes probables, 13 justes |

**À lire avec prudence** : le jeu de contrôle est petit et écrit par l'auteur de l'outil, et les règles ont été ajustées sur cette même application. Sur un autre projet, attends-toi à des fausses alertes. Méthode et détails : [docs/resultats.md](docs/resultats.md).

## Limites
- Seuls les écrans parcourus sont vus. 
- Un changement d'unité ou de format de date n'est pas détecté. Un changement d'énumération l'est seulement si le code compare la valeur.
- Le suivi des valeurs s'arrête aux variables intermédiaires, aux contextes React et aux bibliothèques : l'alerte reste alors « probable ».
- Un champ renommé par l'API mais prévu par le composant qui le reçoit n'est que « à vérifier », sauf nom proche. `save` puis `check` le signale.
- Côté API, une copie faite autrement (`Object.assign`, boucle, bibliothèque de validation) compte comme une lecture de tous les champs.
- Les clés calculées (`data[mois]`) ne sont pas suivies.
- Un champ parfois `null` au moment du `save` n'alerte pas s'il devient toujours `null` : c'est seulement affiché avec `--all`.
- Les exceptions sont reliées à un champ d'après les messages de Chrome et Node. Avec deux lectures très proches, le champ désigné peut être le mauvais.
- Les copies faites avec `{ ...user }`, `Object.assign({}, user)` ou `const { id, ...reste } = user` sont suivies. Un champ absent lu sur une autre sorte de copie (lodash, zod, `structuredClone`, valtio, Redux Toolkit) n'est pas signalé par `watch` seul. `save` puis `check` suit encore la plupart des copies, mais pas les stores MobX.
- Essayé avec Node 20.19 à 25, Vite 4 à 8, React 17 à 19, Express 4 et 5, npm, pnpm et yarn, sur macOS et Linux. Pas essayé sous Windows, ni dans Firefox ou Safari.

## Contribuer

Les retours d'essais sur d'autres applications sont les plus utiles : fausse alerte, oubli, configuration qui ne démarre pas. Ouvre une *issue* avec un petit exemple, **sans donnée ni route privée**.

```bash
npm test
npm run measure
```

## Licence

[MIT](LICENSE)
