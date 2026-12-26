# Résultats détaillés (2026-12-23)

[Retour au README](../README.fr.md)

```bash
npm run verify    # exécute chaque cas et vérifie que son étiquette est vraie
npm run measure   # mesure l'outil sur ces cas
npm run simulate  # casse la réponse de l'API de 1192 façons sur 43 petits écrans
npm test
```
Seuls les problèmes « probables » comptent comme signalés.

## Cas écrits à la main
| Jeu | Écarts trouvés | Fausses alertes | Précision | Rappel |
|---|---|---|---|---|
| `cases` (20), mise au point | 11 / 11 | 0 / 9 | 1,00 | 1,00 |
| `holdout` (12), mise au point | 5 / 5 | 0 / 7 | 1,00 | 1,00 |
| `holdout2` (15), ancien contrôle | 6 / 7 | 0 / 8 | 1,00 | 0,86 |
| `holdout3` (20), ancien contrôle | 11 / 11 | 0 / 9 | 1,00 | 1,00 |
| **`holdout4` (19), contrôle** | **8 / 8** | **0 / 11** | **1,00** | **1,00** |

**Seul `holdout4` compte** : il a été écrit et figé avant le suivi des valeurs transmises, et l'outil n'a pas été ajusté dessus.
Il ne porte que sur ce sujet : 11 absences prévues ailleurs, 8 pièges où l'alerte doit rester. L'outil précédent y donnait
11 fausses alertes. Il est petit, et la même personne a écrit les cas et l'outil. Premières mesures des anciens contrôles :
`holdout2` 0,71 / 0,71, `holdout3` 0,92 / 1,00.
- n01, classé « à vérifier » : nom sans ressemblance, lu avec une valeur par défaut.

## Pannes simulées
Une panne est « visible » si le résultat ou le texte affiché change. « Contrat » : `save` avant la panne, `check` après.

| Essai | Pannes visibles | Sans contrat | Avec contrat | L'un ou l'autre |
|---|---|---|---|---|
| Petits écrans (`npm run simulate`) | 734 | 552 (75 %) | 704 (96 %) | **709 (97 %)** |
| Vrais écrans (`benchmark/browser-faults.js`) | 65 | 38 (58 %) | 64 (98 %) | **64 (98 %)** |

**Sans contrat enregistré, une panne sur quatre à deux sur cinq passe inaperçue : `save` puis `check` est l'usage à retenir.**
- Un changement de casse seul n'est vu que 4 fois sur 11 : un texte simplement affiché ne permet pas de savoir s'il est faux.
- Le contrat avertit aussi pour des changements sans effet visible : 70 des 71 pannes invisibles des vrais écrans,
  dont une partie hors de la zone comparée (menu, en-tête). C'est le but d'un contrat, mais ce n'est pas la preuve d'un bug.
- Les pannes portent sur des champs que le front lit, et les données ne changent pas entre `save` et `check` : c'est le cas favorable.

## Formulaires réels
`benchmark/browser-forms.js` remplit et enregistre les vrais formulaires, **sur une copie de la base et sans accès extérieur**.
34 scénarios (fiches, ventes, stock, paie, modifications), tous enregistrés au moins une fois. Puis chaque enregistrement
est rejoué avec un champ mal nommé ; la panne est « visible » si la réponse de l'API change.

| Champ mal nommé, panne visible | Première mesure | Version actuelle |
|---|---|---|
| Même mot écrit autrement (`fullName` / `full_name`) | 105 / 114 | **107 / 107**, dont 102 « probables » |
| Nom sans rapport | 83 / 115 | **108 / 108**, tous « à vérifier » |

**La seconde colonne a été obtenue en corrigeant les oublis de la première, sur la même application.**
Deux enregistrements dont la réponse varie d'elle-même n'ont pas pu être mesurés, et le nombre de pannes change un peu d'un passage à l'autre.

Relecture des causes « probables » : 10 justes sur 22 au premier passage, puis 8 sur 8 après correction des règles, là aussi sur la même
application. L'une des 8 n'a aucun effet visible (texte de remplacement d'une image).
Les champs « à vérifier » contiennent beaucoup de champs techniques envoyés pour rien, et quelques vrais oublis.

## Autres outils essayés sur `cases`
| Outil | Écarts trouvés (sur 11) | Fausses alertes (sur 9) |
|---|---|---|
| tieline 0.1.4 (`TOOLS_DIR=... npm run tools`) | 2, les écarts de route | 1 |
| Trace MCP 1.0.0 | 0 : son analyse REST existe mais n'est pas branchée | 0 |

## Application réelle : un front de gestion commerciale
Parcours automatique, sans clic, écritures bloquées.
105 écrans, dont 3 restés vides. Les causes « probables » ont été relues dans le code :

| Verdict | Avant le suivi des valeurs | Version actuelle |
|---|---|---|
| Vrai, visible à l'écran (« undefined » ou 0 affiché, photo absente, mauvais bouton) | 4 | 5 |
| Vrai, mais seulement dans un tri, un filtre ou une infobulle | 7 | 7 |
| Vrai, donnée sensible envoyée au navigateur | 1 | 1 |
| Fausse alerte | 6 | 0 |
| **Justes** | **12 sur 18** | **13 sur 13** |

**Ce zéro a été obtenu en ajustant l'outil sur cette application** : sur un autre projet, il faut s'attendre à des fausses alertes.
Les six anciennes sont maintenant « à vérifier ». Après les corrections faites pour les formulaires, un nouveau parcours redonne les 13 mêmes causes (9 écrans vides, faute de temps de chargement). Les causes « à vérifier » n'ont pas été relues une par une.

- Exemple : l'API envoie un indicateur sous un nom, l'écran en lit un autre, proche. Le mauvais bouton s'affiche.
- Trouvé « à vérifier » : un total absent de la réponse, une carte affiche donc toujours 0.
- Le contrat enregistré la veille a signalé un seul changement sur un champ lu : le retrait volontaire d'un champ sensible.

## Deux applications open source (2026-12-26)
Deux applications React et Express publiques, choisies sans connaître leur code, lancées sans accès extérieur.

- **Lancement :** l'une a fonctionné du premier coup. L'autre refusait toutes les requêtes, car la version 0.1.1 ne suivait pas
  les règles de relais du front. Corrigé dans la version 0.1.2.
- **Relecture des causes « probables » :** 0 sur la première, 4 sur la seconde. 2 contiennent un vrai bug visible
  (« NaN undefined » affiché à la place de la mémoire, durée de fonctionnement toujours « N/A »), 2 signalent des absences que
  l'écran supporte bien, dont une fausse alerte nette. La règle n'a pas été ajustée pour ces cas.
- **Pannes simulées :** les réponses réelles sont rejouées avec une panne à la fois, sur 10 écrans. 733 pannes jouées sur 1834 possibles,
  tirées au hasard, les champs lus en priorité.

| Pannes visibles | Sans contrat | Avec contrat |
|---|---|---|
| 391 | 232 (59 %) | **384 (98 %)** |

Sur les 7 manquées, 6 sont des champs parfois `null` qui le deviennent toujours : le contrat l'indique sans en faire une erreur.
La septième porte sur un champ que l'écran ne lisait pas, sans doute un défaut de la mesure.
Le contrat avertit aussi pour 186 des 342 pannes sans effet sur le texte, souvent des identifiants utilisés par les boutons.

### Deux autres applications (même jour)
Une caisse de magasin et un tableau de bord, en TypeScript. Le tableau de bord démarre avec la version 0.1.2 installée depuis npm, la caisse aussi, mais deux défauts apparaissent :

- **Réponses lues par `res.text()` puis `JSON.parse()` :** elles n'étaient pas suivies. La caisse passe de 1 à 12 routes observées.
- **Fichiers utilisant un nom comme `toString` :** 6 fichiers du tableau de bord n'étaient pas analysés, d'où une fausse alerte.

Les deux sont corrigés dans la version 0.1.3. Il reste alors 0 cause « probable » sur la caisse et 2 sur le tableau de bord,
toutes deux sans effet : des champs absents que le code supporte sans que l'outil le voie.

| Pannes simulées visibles, 11 écrans | Sans contrat | Avec contrat |
|---|---|---|
| 139 (394 jouées sur 2697 possibles) | 94 (68 %) | **137 (99 %)** |

Les 2 manquées sont des champs parfois `null` qui le deviennent toujours. Ici, la panne touche toutes les requêtes d'une même route ;
le même changement sur une seule requête parmi plusieurs passe plus souvent inaperçu, car le champ reste présent ailleurs.
Le contrat avertit aussi pour 250 des 255 pannes sans effet sur le texte : les champs lus ont été testés en priorité.

## Compatibilité et résistance (2026-12-26, version 0.1.4)
| Essai | Résultat |
|---|---|
| Vite 4 à 8, React 17 à 19, Express 4 et 5, axios 0.27 et 1, npm, pnpm, yarn (8 combinaisons, version 0.1.3) | 8 sur 8 : les 5 problèmes de l'exemple, aux bonnes lignes |
| Node 20.19, 22.12, 22.15, 23.11 et 25.0 (version 0.1.3) | 5 sur 5 |
| Linux (conteneur) | tests réussis, rapport de l'API reçu |
| 26 façons de charger ou transformer les données (React Query, SWR, Redux, MobX, zod…) | affichage identique avec et sans l'outil |
| 467 120 opérations sur des objets aléatoires | aucune différence avec l'objet d'origine |
| 3 856 fichiers de bibliothèques publiques | analysés sans erreur |
| 199 320 calculs lodash, date-fns et ramda, avec et sans instrumentation | aucune différence due à l'outil |
| 99 lectures de réponses anormales (500, HTML, vide, coupée, gzip, 60 000 lignes…) | aucune différence |
| Liste de 10 000 lignes de 20 champs | environ 0,1 s de plus |

Dans les 26 façons, un même champ mal nommé est lu : 15 cas sur 25 sont signalés sans contrat. Les 10 autres recopient les données avant de les lire.
Une lecture correcte sert de témoin et n'est pas signalée.
Pas testé : Windows, Firefox, Safari.

## Suivi des copies (version 0.1.5)
`{ ...user, x: 1 }`, `Object.assign({}, user)` et `const { id, ...reste } = user` restent reliés à la réponse de l'API.
Les champs ajoutés ou retirés par le code lui-même ne déclenchent pas d'alerte « probable ».

- **Pannes simulées, sans contrat :** 555 sur 734 au lieu de 552, sans alerte inutile en plus.
- **121 470 exécutions de programmes tirés au hasard**, avec et sans instrumentation : aucune différence.
- **Trois applications open source**, même parcours en 0.1.4 et 0.1.5 : exactement les mêmes constats, donc aucune fausse alerte en plus.
- **15 usages** (useState, useReducer, React Query, Zustand, historique, IndexedDB, Web Worker…) : affichage identique.
  IndexedDB, les Web Workers et l'historique acceptent maintenant un objet observé.
