# Refonte de l'interface — journal

Fichier unique concerné : `ed.js` (IIFE autonome, structure Raccourcis Apple).
Contrainte permanente : `node --check ed.js` doit passer.

## Objectif

Réécriture complète et **harmonisation** de l'UI de l'overlay :

- thème **sombre** et thème **clair** complets, bascule dans les réglages ;
- palette soignée (accent, succès, alerte, danger) pilotée par variables CSS ;
- rendu **natif** : listes groupées, contrôles segmentés, typographie unique ;
- apparence configurable depuis les réglages (mode, accent, densité, arrondi,
  animations) avec persistance `localStorage` ;
- aucune ombre lumineuse, aucun dégradé décoratif.

## Architecture

### Jetons de thème

Déclarés sur `:root` avec le préfixe `--ed-*` pour être accessibles aussi aux
modales et au bouton flottant ajoutés dans `document.body` :

| Jeton | Rôle |
| --- | --- |
| `--ed-bg`, `--ed-bg-deep` | fond de page / fonds secondaires |
| `--ed-surface`, `--ed-surface-2`, `--ed-surface-3` | cartes et paliers |
| `--ed-line`, `--ed-line-strong`, `--ed-hover` | bordures et survols |
| `--ed-text`, `--ed-text-2`, `--ed-muted`, `--ed-faint` | hiérarchie de texte |
| `--ed-accent`, `--ed-accent-2`, `--ed-accent-bg`, `--ed-accent-border` | accent |
| `--ed-success`, `--ed-warning`, `--ed-danger` | états |
| `--ed-r-lg`, `--ed-r`, `--ed-r-sm` | rayons |
| `--ed-font`, `--ed-card-shadow` | typographie / élévation |

`#ed-widget` recopie ces jetons sous leurs anciens noms (`--bg`, `--surface`,
`--text`, `--accent`, `--r`…) pour les vues historiques. Le thème actif est
porté par `:root[data-ed-theme="light"]`, l'accent par
`:root[data-ed-accent=…]`, la densité par `:root[data-ed-density="compact"]`
et les animations par `:root[data-ed-motion="off"]`.

### Deux familles de vues

1. **Pages** (`light-wrap` + primitives `pg-*`) : accueil, journal API,
   paramètres. Entête `pg-head` (sur-titre, titre 26 px, sous-titre, action),
   indicateurs `pg-kpis`, cartes `pg-card`, listes/barres/légendes `pg-*`.
2. **Applications** (coquille dédiée) : notes (`nv-*`), devoirs (`cv-*`),
   emploi du temps (`tt-*`), vie scolaire et carnet (`sl-*`), messagerie
   (`ms-*`), espaces (`et-*`), paramètres (`st-*`), applis (`ma-*`), tableau
   blanc (`wb-*`).

### Échelle typographique commune

| Rôle | Taille / graisse |
| --- | --- |
| Titre de page | 26 px / 600, `-.025em` |
| Titre de vue application | 20 px / 600 |
| Titre de carte | 15 px / 600 |
| Libellé de section | 11 px / 600, majuscules, `.08em` |
| Corps | 13 px |
| Secondaire | 12–12,5 px muet |

### Listes groupées

Les contenus listés (matières, devoirs du jour, événements de vie scolaire,
messages, applis, manuels, espaces) ne sont plus une pile de cartes : une seule
carte (`--surface`, 1 px `--line`, rayon `--r-lg`, `overflow:hidden`) contient
des lignes séparées par un filet, avec un état d'appui (`--surface-3`) et un
survol discret (`--surface-2`). C'est ce qui donne le rendu natif.

### Échelle de notes

`ntBand()` renvoie un palier `nt-lvl-0…4` ; le CSS associe chaque palier à un
jeton (`--muted`, `--success`, `--accent`, `--warning`, `--danger` via
`--nt-lvl`, du meilleur au moins bon : vert ≥16, bleu 12–16, ambre 10–12,
rouge <10). Pastilles hexagonales, puces de notes, avatars et barres de
moyennes partagent la même échelle, en clair comme en sombre.

### Réglages persistés

- `ed_theme` : `dark` | `light` | `auto` (défaut `dark`)
- `ed_accent` : `blue` | `violet` | `emerald` | `amber` | `rose`
- `ed_density` : `confort` | `compact`
- `ed_motion` : `1` | `0`
- `ed_roundness` : rayon en px (existant)

## Avancement

### Fait

- Nettoyage : doublons de fonctions et d'icônes supprimés.
- Couche « REFONTE VISUELLE » puis « NATIVE » : surfaces plates, bordures 1 px,
  accent unique, squelettes, états actifs.
- Palette extraite en jetons `--ed-*` sur `:root` + variante claire.
- Module d'apparence appelé avant le premier rendu, avec suivi de
  `prefers-color-scheme` en mode `auto`.
- Section « Apparence » des réglages branchée sur `localStorage`.
- Accents, densité compacte et coupure des animations réellement stylés.
- Vue « Espaces de travail » migrée de sa feuille locale codée en dur.
- `var()` retiré des attributs SVG (non supporté).
- **Accueil réécrit** : entête de page, quatre indicateurs, devoirs en barres,
  notes en légende. Suppression de `generateDonut()` et de `.dash-*` /
  `.home-dark`.
- **Journal API réécrit** avec les primitives `pg-*`.
- **Échelle de notes unifiée** (`nt-lvl-0…4`).
- **`:has()` supprimé** au profit de la classe d'état `.mui-mode`.
- **Bouton d'actualisation flottant** passé sur les jetons `--ed-*`.
- **Passe NATIVE sur tous les espaces** :
  - barre latérale : lignes de 38 px, actif sur `--accent-bg` ;
  - notes : entête en deux cartes, contrôle de trimestre segmenté, chiffres
    alignés sur les indicateurs de l'accueil, matières en liste groupée,
    pastilles 44 px, titres de section en majuscules discrètes ;
  - devoirs : indicateurs en carte à trois colonnes (empilées sur mobile),
    devoirs du jour en liste groupée, titres de carte en libellés ;
  - vie scolaire / carnet : lignes séparées par un filet, icônes sur
    `--accent-bg`, rail latéral allégé ;
  - emploi du temps : colonnes en `--surface-2`, cours en cartes plates,
    rail allégé, boutons de 32 px ;
  - messagerie : lignes de 11 px de padding, sélection avec filet d'accent,
    lecteur aéré, aperçu sur une ligne ;
  - applis / manuels / espaces : listes groupées, action à droite, icônes 40 px ;
  - tableau blanc : barre d'outils compacte, boutons de 30 px ;
  - réglages : cartes 16/18 px, typographie alignée sur le reste ;
  - champs et pastilles : hauteurs et rayons communs (36 px, `--r-sm`).
- **Couche CSS assainie** : suppression de `.hui-*`, `.dash-*`, `.home-dark`,
  `.set-dark` et des classes mortes, 23 ombres neutralisées, dégradés
  décoratifs aplatís.
- Boutons hérités (`.btn-ed`) et états vides unifiés.

- **Réécriture en modules des pages « Notes » et « Cahier de texte »**
  (couche CSS `MODULES — Notes & Cahier de texte`, préfixes `nv-*` / `cv-*`) :
  - *Notes* : entête avec sélecteur de trimestre segmenté et tri, bloc
    « moyenne générale » (chiffre 42 px, jauge 0-20, repère à 10) + grille de
    quatre indicateurs (annuelle, médiane, meilleure matière, matières ≥ 10),
    module **Moyennes par matière** — une barre horizontale par matière plus
    une barre « moyenne générale » accentuée, échelle 0-20 en dessous —,
    matières en liste groupée (pastille hexagonale, notes en puces, écart à la
    générale), module Répartition (barre segmentée + légende) et module
    Dernières notes ;
  - *Fiche matière* : jauge avec repère de la moyenne générale, quatre
    indicateurs (évaluations, coefficient, écart à la générale, simulées),
    actions, puis évaluations en lignes (pastille, date, commentaire,
    coefficient, masquer/démasquer) et notes simulées (activer/supprimer) ;
  - *Devoirs* : entête et progression de la semaine, grille de quatre
    indicateurs, module **Charge de la semaine** (sept barres empilées
    fait/total, cliquables), calendrier et liste du jour côte à côte, module
    Matières de la semaine ;
  - *Liste du jour* : lignes groupées avec point d'état, type (devoir ou
    évaluation), bouton rond « fait », panneau de détails dépliable (le
    chargement paresseux de `contenu` est conservé) ;
  - les hooks fonctionnels sont inchangés : `ntSort`, `retour-notes`,
    `ajoutSimuBtn`, `viderSimuBtn`, `masquer-note-btn`, `sim-active-cb`,
    `sim-suppr-btn`, `cdtPrev` / `cdtNext`, `.cdt-day[data-dk]`, `#cdtListe` ;
  - décimale française (virgule) sur les moyennes de la page Notes.
- **Emploi du temps réécrit de zéro** (couche `MODULES — Emploi du temps`,
  préfixe `tt-*`) : une seule grille horaire pour le jour et la semaine
  (colonne d'heures 08–18, une colonne par jour, blocs positionnés à la
  minute), chevauchements répartis automatiquement en colonnes, teinte stable
  par matière, ligne « maintenant » dans la colonne du jour, en-tête de page
  avec navigation ‹ Aujourd'hui ›, contrôle segmenté Jour/Semaine, rail
  latéral (mini-calendrier, « À venir » avec progression du cours en cours,
  filtre Tout/Cours/Perso) et feuille « Nouvel événement ». Vue jour par
  défaut sous 760 px. La couche données est inchangée (fetch, cache, cache
  local, événements `localStorage`).
- **Notes réorganisées** : un seul module « Matières » porte désormais la barre
  de moyenne générale puis une barre horizontale par matière — le module
  « Moyennes par matière » qui dupliquait la même liste a été supprimé. Une
  phrase d'écart à 10 complète la jauge du bloc principal.
- **Messagerie réécrite** (`ms-*`) : rail dossiers + tags, liste avec avatars,
  aperçu, tags et pièces jointes, lecteur (sujet, expéditeur, corps, tags,
  pièces jointes), accès aux dossiers en chips sur tablette et mobile ; en
  lecture, la liste laisse la place au message sous 860 px.
- **Vie scolaire / carnet réécrits** (`sl-*`) : frise groupée par mois,
  pastille de date, icône typée, statut (signé / à signer / justifié), détail
  dépliable, rail « Ce mois-ci » et « Derniers événements », filtres
  segmentés.
- **Espaces de travail réécrits** (`et-*`) : barre latérale dossiers/fichiers,
  fil d'Ariane, tuiles de dossiers, liste de fichiers avec téléchargement ;
  la feuille de style dédiée est réécrite (plus de styles codés en dur) ;
  `manuels()` (page hors navigation principale) garde son rendu.
- **Paramètres réécrits** (`st-*`) : sections Apparence / Notes et affichage /
  Données, contrôles segmentés, pastilles d'accent, interrupteurs, curseur
  d'arrondi ; tous les identifiants et gestionnaires sont conservés.
- Vérifications de cette passe : `node --check ed.js` ; HTML de l'emploi du
  temps, des paramètres et des espaces exécuté hors navigateur avec des
  données factices et validé (équilibre des balises ; 7 colonnes, 11 blocs,
  chevauchements découpés) ; HTML des vues notes / matière / devoirs toujours
  valide ; accolades CSS 1577/1577 ; aucun jeton `--*` utilisé sans définition.

### Correctifs — devoirs, messagerie, repère de moyenne

- **Devoirs** : le cahier global ne renvoie pas toujours tous les jours, donc
  des journées remplies affichaient « Aucun devoir ce jour-là ». Chaque jour est
  désormais complété via `cahierdetexte/<date>.awp` (file d'attente de 4
  requêtes max, cache mémoire par jour dans `window.__cdt.jours`), pour la
  semaine affichée, le jour sélectionné et tout le mois du calendrier. Un état
  « Chargement des devoirs… » remplace le faux vide ; liste, pastilles du
  calendrier, charge de la semaine et en-tête se rafraîchissent ensuite en un
  seul rendu (debounce 150 ms, scroll conservé).
- **Messagerie** : `itemHtml()` lisait `m.files[0].libelle` sans vérifier que
  le tableau n'était pas vide ; l'exception laissait la boîte annoncée à 36
  messages mais visuellement vide. Garde
  `Array.isArray(m.files) && m.files.length` et ligne de secours si une ligne
  reste illisible, pour qu'un message cassé n'efface pas les autres.
- **Notes** : chaque barre par matière porte un repère vertical en pointillé
  calé sur la moyenne générale (`left = moyTri / 20`), avec la valeur en
  infobulle — l'écart à la moyenne se lit sans comparer les nombres.
- **Carnet de correspondance** : les remarques (travail / comportement)
  n'apparaissaient pas, la vue ne lisait que `correspondances` du payload
  `eleveCarnetCorrespondance.awp`. Elle lit maintenant les trois tableaux du
  carnet (`correspondances`, `remarques`, `suivis`), reconnaît le type porté par
  chaque entrée (`type`, `typeElement`, `categorie`… y compris sous forme
  d'objet `{ libelle }`) et affiche « Remarque travail » / « Remarque
  comportement » au lieu d'un libellé générique. Dans la vie scolaire, une
  `sanctionEncouragement` de type « Remarque … » n'est plus étiquetée
  « Sanction ». Enfin, un échec du rafraîchissement (réseau ou code ≠ 200) ne
  remplace plus le carnet par une liste vide : les données déjà chargées sont
  conservées.
- Vérifications de cette passe : `node --check ed.js` ; harnais Node
  `/tmp/check_fixes.js` (29 jours demandés sans doublon, jour sélectionné
  chargé et affiché, pastille calendrier présente, rendu final stable,
  `itemHtml(files: [])` sans erreur, ligne + pièce jointe rendues) ;
  `nv-sbar-avg` présent sur chaque barre (13,90/20 → `left:69.50%`).
- Vérifications carnet : `node --check ed.js` et harnais
  `/tmp/check_carnet.js` (16 assertions : correspondance classique, remarque
  typée par objet, tableaux `remarques` et `suivis`, plus de faux état vide,
  comptage du sous-titre, remarque de vie scolaire plus étiquetée « Sanction »,
  exclusion du carnet en vue scolaire, données conservées après échec réseau et
  après code 500).

### Passe 6 — devoirs, notes, stockage, arrondi, croisement EDT, purge CSS

- **Devoirs des autres jours** : un seul point d'entrée (`cdtRequete(dk)`)
  remplace les deux chemins qui interrogeaient `cahierdetexte/<date>.awp` avec
  des versions d'API différentes ; la réponse est mémorisée et partagée entre
  le détail d'un devoir et le calendrier. Chaque jour porte un état
  `{ taches, attente, erreur }` : un échec réseau ou un `code ≠ 200` n'efface
  plus les devoirs déjà connus et affiche « Impossible de charger ce
  jour-là — Réessayer » (bouton `#cdtRetry`, relance forcée du seul jour).
  La précharge d'un mois n'a lieu qu'une fois par mois (`cdtMoisCharges`) au
  lieu d'être relancée à chaque rendu ; parallélisme ramené à 3 requêtes.
- **Parsing des notes** : nouveau `noteNum(n)` (près de `coefNote`) qui
  normalise sur 20 en acceptant `12,5`, `12/15`, `15/20`, les nombres et les
  `noteSur` textuels, et écarte `NE`, `Abs`, vide, `—` et `nonSignificatif`.
  Tous les calculs y passent désormais : construction des trimestres, moyennes
  par matière (réelles + simulées), répartition, détail d'une matière,
  rafraîchissement et compteurs de l'accueil — plus de `parseFloat` dispersés
  qui interprétaient `12/15` comme 12 sur 20.
- **Stockage** : helpers `lsLire` / `lsJSON` / `lsEcrire` + entretien au
  démarrage (`lsEntretien`, schéma `ed_schema = 2`). Une valeur corrompue est
  écartée au lieu de faire échouer tout le script au démarrage ; un quota
  plein vide les caches d'emploi du temps et réessaie ; les caches
  `ed_edt_cache_*` de plus de trois jours sont supprimés et six au maximum
  sont conservés. Toutes les préférences passent par ces helpers.
- **`ed_roundness` réconcilié avec les jetons** : `appliquerRond()` ne pose
  plus une règle `!important` sur une liste de sélecteurs, il écrit
  `--ed-r` / `--ed-r-sm` / `--ed-r-lg` sur `<html>` (rayon de base, 0,75× et
  1,4×). Toutes les surfaces suivent donc le curseur, y compris `--r-xl`
  dérivé. Valeur par défaut portée à 12 px pour coller aux jetons d'origine.
- **Croisement emploi du temps ↔ devoirs** : dans Devoirs, « Cours du jour »
  liste les cours du jour sélectionné (une requête EDT par jour, cache 30 min
  avec dédoublonnage des appels en vol) et rapproche chaque cours des devoirs
  de la même matière (comparaison insensible à la casse et aux accents) ; les
  devoirs sans cours ce jour-là sont regroupés à part. Dans l'emploi du temps,
  l'en-tête de chaque colonne porte une pastille `.tt-dv` avec le nombre de
  devoirs restants (`cahier[dkey]`, sans requête supplémentaire).
- **Purge CSS morte** : audit scripté (classes des deux blocs `<style>`
  confrontées au reste du fichier), puis suppression par passes : 573 règles
  entièrement mortes, 117 puis 77 sélecteurs morts retirés de listes mixtes,
  19 blocs `@media` vidés. Feuille 168 810 → 106 392 octets (−37 %), accolades
  équilibrées (2223/2223) et **aucune classe encore utilisée perdue**
  (vérifié par comparaison avant/après sur les 678 classes d'origine). Restent
  ~10 règles mortes portant un modificateur générique (`.active`, `.open`…) qui
  n'est pas distinguable automatiquement.
- Vérifications de cette passe : `node --check ed.js` ; harnais
  `/tmp/check_notes.js` (13 cas de `noteNum` : virgule, `x/y`, `NE`, `Abs`,
  `nonSignificatif`, note sur 10, valeur numérique ; 4 cas de rapprochement de
  matières) ; audit et vérification CSS (`/tmp/cssaudit.js`,
  `/tmp/cssverify.js`) ; équilibre des accolades avant/après chaque passe.
- Toujours non vérifié : rendu réel dans Safari (session EcoleDirecte
  requise) et réponse de l'API EDT pour un jour passé.

### À faire

- [ ] Voir le rendu réel dans Safari (non vérifié ici : l'overlay ne tourne
  qu'avec une session EcoleDirecte via le Raccourci).
- [ ] Passe de contraste fine sur iPad (largeurs 768–1024).
- [ ] Finir la purge : ~10 règles `.cdt-*`/`.mui-*` restantes, mêlées à des
  modificateurs génériques (`.active`, `.open`), à trancher à la main.
- [ ] Fusionner les règles historiques de notes/devoirs/messagerie pour faire
  tomber les surcharges `!important` au lieu de les empiler.
- [ ] Confirmer sur un compte réel que `cahierdetexte/<date>.awp` répond pour
  les jours passés et les mois suivants (sinon réduire la précharge au mois
  visible), que « Cours du jour » correspond bien à l'emploi du temps et que
  le bouton « Réessayer » récupère un jour en échec.
- [ ] Vérification headless (captures) en clair et en sombre.
- [ ] Prettier : aucune installation locale dans le dépôt.
