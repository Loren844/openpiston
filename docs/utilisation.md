# Utilisation

OpenPiston a une page par usage. Chaque page s’ouvre aussi au clavier : `g` puis la lettre (`?` affiche la liste).
`Ctrl + K` (`⌘ + K` sur Mac) cherche partout : voir [Recherche globale](#recherche-globale-ctrl--k).

| Page | Raccourci | Ce qu’on y trouve |
| --- | --- | --- |
| Vue d’ensemble | `g v` | Nouvelles offres, relances dues, *À faire cette semaine*, problèmes de lecture du dépôt |
| Offres | `g o` | Toutes les offres, recherche, filtres (statut, catégorie et tag d’entreprise, mode de travail, ville, distance, contrat, site, dates), sources de veille manuelle, navigation précédente / suivante sur chaque fiche |
| Triage | `g t` | File de triage des nouvelles offres une par une (retenir, à postuler, écarter avec motif rapide, annuler) |
| Candidatures | `g c` | Les offres auxquelles vous avez postulé, avec relances et réponses ; vue liste ou tableau (Kanban) |
| Documents | `g d` | CV et lettres du dépôt, éditeur LaTeX, commits locaux, **coffre à pièces annexes** |
| Agenda | `g a` | Entretiens, **tests techniques (échéances)**, relances et contacts à reprendre, export `.ics` et **abonnement calendrier** pour le téléphone |
| Questions | `g q` | Banque de questions d’entretien et réponses préparées |
| Modèles | `g l` | Bibliothèque de modèles de messages et réponses courtes ATS (copie en 1 clic, variables `{{…}}`) |
| Entreprises | `g e` | Une fiche par entreprise : catégorie, tags, notes, offres et contacts |
| Carte | `g m` | Planisphère : point de départ, offres placées, distances à vol d’oiseau |
| Contacts | `g r` | Recruteurs et personnes rencontrées, échanges, liens avec les offres |
| Statistiques | `g s` | Taux de candidature/réponse/entretien, délais, conversion par canal, exports CSV / Markdown / JSON |
| Profil | `g p` | Coordonnées, CV, `profil.md`, entreprises suivies (cibles prioritaires, grands groupes), checklist avant envoi |
| Données | `g b` | Sauvegarde et restauration de `/data` |

Rien de ce que vous faites ici n’est envoyé à un recruteur : OpenPiston **enregistre** ce que vous avez fait ailleurs.
Le dépôt n’est modifié que par l’éditeur (CV, lettres, `profil.md`), avec un commit local que vous relisez avant.

## Suivi des candidatures

Ce que vous saisissez est enregistré dans **`/data/suivi.json`**. Le dépôt
n’est jamais modifié, et OpenPiston **n’envoie jamais rien** : il enregistre ce que vous avez fait ailleurs.

- **Statut** : nouvelle → retenue → à postuler → candidature faite → entretien → offre / refus, ou écartée. Le statut
  choisi dans OpenPiston **prime sur celui du dépôt** ; « Revenir au statut du dépôt » efface votre choix.
- **Candidature faite** : uniquement depuis la *Vérification avant envoi*, une fois tous les points de la checklist cochés
  (7 points par défaut, personnalisables depuis *Profil → Checklist avant envoi*). La date d’envoi est celle du jour,
  modifiable. Les étapes suivantes (entretien, refus…) ne redemandent pas la checklist.
- **Relance prévue le** : date libre ou raccourcis 7, 10 et 14 jours ; « Faite » l’inscrit dans l’historique. Les
  relances dues apparaissent dans la vue d’ensemble, la page Candidatures et un compteur dans le menu.
- **Candidatures sans réponse (dormantes)** : les offres au statut *candidature faite* ou *entretien* sans relance
  programmée ni entretien à venir depuis un seuil configurable (14 jours par défaut, modifiable localement : 7, 14, 21
  ou 30 jours) sont signalées dans la vue d’ensemble, sur *Candidatures* (liste et Kanban) et sur leur fiche, avec des
  actions manuelles rapides (*Programmer une relance* ou *Clôturer sans réponse*). Les offres sans date d’envoi ne sont
  jamais supposées dormantes, et aucun statut ne change tout seul.
- **Motifs de clôture** : sur une offre au statut *refus*, vous pouvez indiquer un motif facultatif (*sans réponse*,
  *profil / expérience*, *salaire / conditions*, *poste pourvu*, *abandon de ma part*, *autre*) et une précision libre.
  Leur répartition apparaît dans *Statistiques* dès qu’au moins un refus existe.
- **Notes** libres, enregistrées en quittant le champ ou avec Ctrl + Entrée.
- **Historique** : chaque changement (statut, date d’envoi, relance, rattachement) est horodaté.
- **Rattachement manuel** : *Dossier de candidature → Modifier* pour choisir un autre CV ou une autre lettre, n’en
  rattacher aucun, ou revenir au rattachement automatique. « Confirmer ce document » valide une suggestion.
- **Statistiques** : taux de candidature, de réponse et d’entretien, délais publication → candidature et candidature →
  réponse (médianes), candidatures par semaine, répartition et conversion (réponses, entretiens) par site, type
  d’entreprise, mode de travail, ville et contrat. Une candidature dont le statut vient du dépôt n’a pas de date
  d’envoi : elle compte dans les taux, pas dans les délais (rien n’est deviné). *Exporter les démarches…* génère un
  fichier CSV (Excel/LibreOffice) ou un bilan Markdown sur une période choisie, directement dans le navigateur.

### Vue tableau (Kanban) et comparateur d’offres

Sur la page *Candidatures*, le bouton **Tableau** affiche une colonne par statut : retenue, à postuler, candidature
faite, entretien, offre, refus. Glissez une carte d’une colonne à l’autre pour changer son statut, ou utilisez les
flèches ‹ › de la carte (au clavier : Tab puis Entrée). Le choix *Liste* / *Tableau* est retenu par le navigateur.

Comme ailleurs, **rien n’est envoyé** : déplacer une carte enregistre un statut. Vers *Candidature faite*, tant que la
checklist n’est pas complète, la carte ouvre la *Vérification avant envoi* au lieu de changer de colonne. Les offres
nouvelles et écartées n’apparaissent pas dans le tableau (elles restent sur la page *Offres*).

Sur chaque fiche offre, la carte **Conditions & package** permet de saisir (tout est facultatif) le salaire fixe brut
annuel, le variable, l’intéressement/participation, les avantages, le télétravail confirmé, la date de début envisagée,
la date limite de réponse et vos notes de négociation (dans `/data/suivi.json`). L’onglet **Comparateur** de la page
*Candidatures* (ou `Ctrl + K` → *Comparateur d’offres*) permet de comparer **2 à 4 offres côte à côte** (entreprise,
ville & distance depuis *Carte*, contrat, mode de travail, package, date limite, notes). Tout champ non renseigné
affiche `non indiqué` : aucune estimation de salaire net ni conversion n’est jamais inventée.

### Triage des nouvelles offres (`g t`) et navigation sur une fiche

Depuis la vue d’ensemble ou la page *Offres*, le bouton **Trier les nouvelles** (ou le raccourci `g t`) ouvre les offres
au statut *nouvelle* une par une : poste, entreprise, badges, distance, contrat, mode de travail, salaire, expérience et
annonce. Décidez au clic ou au clavier : **Retenir** (`r`), **À postuler** (`p`), **Écarter** (`e`, avec motif rapide ou
libre ajouté aux notes), **Passer** (`→` / `j`), **Précédente** (`←` / `k`), et **Annuler** (`u`) pour revenir sur la
dernière décision.

Sur n’importe quelle fiche d’offre ouverte depuis *Offres*, la vue d’ensemble ou le triage, les boutons **Précédente** /
**Suivante** (et les touches `←` / `→` ou `k` / `j`) parcourent directement la liste filtrée en cours, et `Échap` ramène
à la liste avec ses filtres conservés.

**Copies automatiques.** Chaque écriture est atomique. Avant la première modification du jour, une copie est faite dans
`/data/sauvegardes/suivi-AAAA-MM-JJ.json` (30 jours gardés). *Statistiques → Exporter le suivi* télécharge le fichier.
Si `suivi.json` devient illisible (modifié à la main), OpenPiston **ne l’écrase pas** : le suivi passe en lecture
seule et l’erreur s’affiche dans la vue d’ensemble. Restaurez une copie, OpenPiston la relit tout seul.

## Profil (`g p`)

- **Coordonnées et liens**, chacun avec *Copier* (les liens sont copiés en adresse complète `https://…`) et un
  crayon pour le modifier sur place.
  - Une coordonnée **lue dans `profil.md`** est remplacée dans le fichier, à l’endroit exact où elle est écrite (le
    reste de la ligne ne change pas), puis enregistrée dans un **commit local** comme dans l’éditeur. Si la valeur
    apparaît plusieurs fois dans la section, ou si le fichier a changé entre-temps, rien n’est modifié.
  - *Ajouter une coordonnée* propose deux destinations : **`profil.md`** (une ligne `- Libellé : valeur` à la fin de
    la section de contact, commit local, lue par vos agents) ou **OpenPiston seulement** (`/data/infos.json`, le dépôt ne
    change pas, les agents ne la voient pas).
  - **Modifier profil.md** ouvre le fichier entier dans l’éditeur : Markdown à gauche, rendu à droite, *Différences*,
    *Enregistrer* (`Ctrl + S`), brouillon gardé dans le navigateur. Pas de compilation.
- **Mes CV** : le CV de base du dépôt (`cv/cv-fr-AAAA-MM.pdf` le plus récent), plus ceux que vous ajoutez :
  - un **lien** (votre site, un Drive…) : affiché, à ouvrir dans un nouvel onglet ou à copier. **OpenPiston ne le
    télécharge jamais** (aucun appel extérieur), donc pas d’aperçu dans la page ;
  - un **PDF importé** (10 Mo au plus) : gardé dans `/data/cv/`, avec aperçu et téléchargement.

  L’étoile désigne le **CV principal** (par défaut, celui du dépôt). Tout est enregistré dans **`/data/infos.json`**,
  jamais dans le dépôt.
- **Entreprises suivies** : deux listes, une entreprise par ligne, au format `Nom` ou `Nom : alias 1, alias 2`.
  - **Cibles prioritaires** : les entreprises qui vous intéressent le plus. Leurs offres portent un badge étoilé,
    remontent dans la vue d’ensemble (carte *Cibles prioritaires*) et se filtrent sur la page *Offres* (case
    *Cibles prioritaires et grands groupes*).
  - **Grands groupes** : le badge *grand groupe* quand la fiche ne le précise pas.

  Une offre correspond quand le nom ou un alias apparaît en mots entiers dans le nom de l’entreprise, sans accents ni
  casse (`Avelor` reconnaît « Avelor Aéronautique », pas « Avelorix »). Les
  listes sont gardées dans **`/data/entreprises.json`**, jamais dans le dépôt, et la page se met à jour tout de
  suite. Le fichier peut aussi se modifier à la main ; il est relu automatiquement.
- **Checklist avant envoi** : personnalisez, réordonnez, ajoutez ou supprimez les points exigés avant de marquer une
  offre *candidature faite* (7 points par défaut, réinitialisables en un clic). Enregistrée dans
  **`/data/checklist.json`**, jamais dans le dépôt, et comprise dans la sauvegarde.
- Sans clone Git (dossier du dépôt monté directement), `profil.md` est en lecture seule.

**Si une offre change d’ID** dans le journal, son suivi est conservé mais n’est plus affiché ; un avertissement donne
l’ancien ID dans la vue d’ensemble.

## Documents et éditeur (`g d`)

La page **Documents** liste tous les CV et lettres du dépôt, chacun avec *Modifier* s’il a un `.tex`. On y arrive
aussi depuis le dossier de candidature d’une offre et depuis la vérification avant envoi (*Corriger dans l’éditeur*).

- **À gauche** le source LaTeX (coloration, numéros de ligne, recherche `Ctrl + F`), **à droite** le PDF. **Compiler** :
  bouton ou `Ctrl + S` (`⌘ + S`). Les erreurs de pdflatex s’affichent avec leur ligne (cliquable) et sont soulignées
  dans le source ; les débordements de marge sont signalés. Sur téléphone, deux onglets *Source* / *Aperçu PDF*.
- **Différences** : votre version comparée à la version enregistrée, ou à n’importe quel commit précédent du fichier.
- **Enregistrer** : seulement une version qui vient de compiler sans erreur. Les différences s’affichent une dernière
  fois, puis le `.tex` **et son PDF** partent dans **un commit local** dans le clone du dépôt (message facultatif). Le PDF montré
  par la vérification avant envoi correspond donc toujours au source.
- **Brouillon** : tant qu’il n’est pas enregistré, le texte est gardé dans le navigateur. Une page rechargée ou un
  onglet fermé ne font rien perdre.
- **Fichier modifié pendant l’édition** (synchronisation, agent) : un bandeau le signale. Vous pouvez *Comparer*,
  *Garder ma version* (elle remplacera la nouvelle, différences affichées avant) ou *Prendre la nouvelle version*.
  L’enregistrement d’un fichier qui a changé sans que vous l’ayez vu est refusé.

**Commits locaux** (carte *Modifications enregistrées sur le serveur*, et compteur dans le menu) :

- **Envoyer sur GitHub** : un `git push` après confirmation, **uniquement si** `OPENPISTON_PUSH_MANUEL: "oui"` et un
  jeton *Contents : Read and write*. Désactivé par défaut. Il n’y a aucun envoi automatique.
- **Télécharger le patch** : les commits au format `git format-patch`, à appliquer ailleurs avec `git am`.
- **Abandonner** : les fichiers reviennent à la version de GitHub ; une copie des commits est gardée dans
  `/data/sauvegardes/commits-locaux-….patch`.

**Conflit** : si les agents modifient les mêmes lignes qu’un commit local pas encore envoyé, la synchronisation
s’arrête sans rien changer et le menu affiche `!`. Téléchargez le patch si besoin, abandonnez les commits locaux,
synchronisez, puis refaites la modification dans l’éditeur. Pour l’éviter : envoyez vos commits rapidement.

Les commits ont pour auteur `OpenPiston (éditeur du dashboard) <openpiston@localhost>`, modifiable avec `OPENPISTON_GIT_NOM` et
`OPENPISTON_GIT_EMAIL`.

**Coffre à pièces annexes** (bas de la page *Documents*) : stockez localement vos diplômes, relevés de notes, lettres
de recommandation, attestations ou portfolio (PDF, PNG, JPEG, WebP, ZIP ; 15 Mo max, format vérifié sur le contenu réel).
Aperçu intégré pour les PDF et images, téléchargement en un clic, et rattachement facultatif à vos offres depuis la carte
*Pièces annexes* de chaque fiche offre. Tout est gardé dans **`/data/pieces.json`** et **`/data/pieces/`**, jamais dans
le dépôt Git, et compris dans la sauvegarde.

## Offres ajoutées à la main et sources de veille

*Offres → Ajouter une offre* pour une offre que vos agents n’ont pas trouvée (salon,
réseau, candidature spontanée) : poste et entreprise obligatoires ; lieu, contrat, origine, lien, date de publication
et texte de l’annonce facultatifs. Elle est gardée dans **`/data/offres.json`**, jamais dans le dépôt, et vos agents
ne la voient pas. Elle se suit comme les autres (statut, checklist, relances, notes, entretiens) ; le salaire,
l’expérience demandée et le mode de travail (présentiel, hybride, télétravail) sont tirés du texte collé sans rien
deviner. Elle porte le badge *ajoutée à la main*, et se modifie ou se supprime depuis sa page (la suppression efface
aussi son suivi, après confirmation). Si son lien est déjà celui d’une offre du dépôt, un avertissement le signale
dans la vue d’ensemble.

*Offres → Sources de veille* rassemble vos liens de veille manuelle (recherches filtrées sur des sites d’emploi, pages
carrières d’entreprises cibles, associations) avec leur date de dernière consultation. Cliquer sur un lien ou sur
*Vue* enregistre la date du jour, et les sources les moins récemment vérifiées remontent en premier. OpenPiston
n’interroge jamais ces URL lui-même. La liste est gardée dans **`/data/sources.json`**, jamais dans le dépôt, et
comprise dans la sauvegarde.

## Entretiens, tests techniques et agenda

Carte *Entretiens* sur la page d’une offre : date, heure (facultative), type (téléphone, visio, sur
place, technique, RH, autre), lieu ou lien (les URL `http(s)` sont directement cliquables), interlocuteurs, **contacts
liés** du carnet (avec accès rapide à leur fiche ou création d’un nouveau contact), préparation et compte rendu en
Markdown. Enregistrés dans `suivi.json` et dans l’historique. Ajouter un entretien à une offre au statut *candidature
faite* la passe à *entretien* ; aucun autre statut ne change tout seul. Un entretien passé sans compte rendu est signalé.

Carte *Tests techniques & études de cas* sur la page d’une offre : titre/sujet, type (exercice à la maison, live coding,
étude de cas, QCM, autre), statut (*à faire*, *en cours*, *rendu*, *corrigé*), **date limite** facultative, lien vers
l’énoncé ou le dépôt (jamais interrogé par OpenPiston), et consignes/débriefing en Markdown. Dès qu’une date limite est
renseignée, le test apparaît dans l’**Agenda**, *À faire cette semaine* et l’export **`.ics`** (un test passé non rendu
remonte dans *En retard*).

**Agenda** (`g a`) : entretiens, échéances de tests techniques, relances et contacts à reprendre en retard, du jour, des 7 prochains jours et plus
tard, plus les entretiens et tests terminés des 30 derniers jours, avec accès direct à l’offre, la fiche entreprise, les contacts liés à
l’entretien et le lien visio. La vue d’ensemble montre la carte *À faire cette semaine*. **Exporter (.ics)** télécharge
un fichier à importer dans votre calendrier (heure locale, durée d’une heure ; sans heure : journée entière ; tests et relances
en journée entière). OpenPiston ne se connecte à aucun calendrier.

**S’abonner sur le téléphone** crée un lien secret (`/api/abonnement/<jeton>.ics`) que le calendrier du téléphone relit
tout seul, sans export : mêmes événements, plus des rappels optionnels (entretien 1 h avant ; relances, tests et
contacts à 9 h le jour même). Sur iPhone ou Mac, le bouton *Ajouter au calendrier* l’ajoute en un geste (pour les
rappels, désactivez « Supprimer les alarmes » dans les réglages de l’abonnement). Sur Android, passez par l’application
libre ICSx⁵. N’utilisez pas *Google Agenda → À partir de l’URL* : ce sont les serveurs de Google qui iraient chercher le
lien, et OpenPiston n’est pas joignable depuis Internet. Le téléphone se met à jour quand il joint OpenPiston (réseau
local ou VPN) et garde sinon la dernière version. *Nouveau lien* rend l’ancien inutilisable ; *Désactiver* coupe le flux.

**Briefing d’entretien** : depuis la carte *Entretiens* d’une offre, l’*Agenda* ou *À faire cette semaine*, le bouton
**Briefing** ouvre une vue tout-en-un dédiée à l’appel (infos pratiques et lien visio, interlocuteurs avec copie rapide
des coordonnées, notes de préparation, banque de questions filtrée avec case *posée*, résumé du poste et notes de la
fiche entreprise, aperçu intégré du CV et de la lettre envoyés, et prise de notes *Compte rendu* en direct avec
sauvegarde automatique dans `/data/suivi.json`). Un bouton **Modèles** permet aussi de copier un message de remerciement
dès la fin de l’entretien.

## Questions d’entretien (`g q`)

Une banque de questions et de **réponses préparées** (Markdown), classées par thème : présentation, motivation,
technique, projets et expériences, mises en situation, entreprise et poste, salaire et conditions, *à poser au
recruteur*, autre. Une question peut viser une entreprise et certains types d’entretien ; sans précision, elle vaut
pour tous.

- Banque vide : **Ajouter les questions courantes** en crée une dizaine, **sans réponse**. Rien n’est rédigé à votre
  place : la réponse, c’est vous qui l’écrivez.
- Filtre *Sans réponse* pour voir ce qui reste à préparer ; recherche dans les questions et les réponses.
- Sur la page d’une offre, chaque entretien a un bouton **Questions** : celles de l’entreprise d’abord, puis celles du
  type d’entretien, puis les générales, vos questions *à poser* en dernier. Cliquez une question pour relire votre
  réponse ; cochez **posée** après l’entretien. *Noter une question pour cette entreprise* ajoute celle qu’on vient
  de vous poser.

Tout est dans **`/data/questions.json`**, jamais dans le dépôt, et compris dans la sauvegarde.

## Modèles de messages et réponses ATS (`g l`)

Une bibliothèque pour vos **relances**, **remerciements post-entretien**, **prises de contact**, **présentations** et
**réponses courtes ATS** (disponibilité, mobilité, prétentions, « pourquoi cette entreprise »…). OpenPiston **n’envoie
jamais rien** : chaque modèle se copie en un clic dans le presse-papiers.

- **Variables** : écrivez `{{entreprise}}`, `{{poste}}`, `{{interlocuteur}}`, `{{date_candidature}}` (ou toute autre
  variable `{{nom}}` de votre choix). Une variable sans valeur reste visible telle quelle (`{{interlocuteur}}`) et n’est
  jamais devinée ; vous pouvez la remplir à la volée avant de copier.
- **Squelettes de départ** : lorsque la bibliothèque est vide, le bouton *Ajouter 4 squelettes de départ* propose des
  trames avec des repères `[à compléter]` à adapter vous-même.
- **Accès contextuel** : le bouton **Modèles** sur la page d’une offre préremplit `{{entreprise}}`, `{{poste}}` et
  `{{date_candidature}}` et propose en un clic les contacts liés à l’offre ou à l’entreprise pour `{{interlocuteur}}`.
  Sur la fiche d’un contact, il préremplit `{{interlocuteur}}` et `{{entreprise}}`.

Tout est dans **`/data/modeles.json`**, jamais dans le dépôt, et compris dans la sauvegarde.

## Entreprises (`g e`)

Une fiche par entreprise, avec ses offres (statut, date) et ses contacts, et deux raccourcis pour **ajouter une offre**
ou **ajouter un contact** déjà pré-remplis avec le nom de l’entreprise. Les offres d’une même entreprise sont
regroupées sans tenir compte de la casse, des accents, de ce qui est entre parenthèses ni de la forme juridique :
« Cortex Mobilité SAS » et « cortex mobilite » sont la même entreprise. Pour un autre nom (filiale, ancien nom),
ajoutez un **alias**.

- **Catégorie** : startup, PME, ETI, grand groupe, ESN ou cabinet de conseil. Elle vient, dans cet ordre, de votre
  choix sur la fiche, du champ `Type d'entreprise` de la fiche d’offre la plus récente du dépôt, puis de la liste des
  grands groupes (*Profil → Entreprises suivies*). Sinon l’entreprise reste *non classée* : rien n’est deviné. La
  page indique d’où vient la catégorie.
- **Tags** (« drones », « défense », « Rust »…) choisis dans une liste déroulante des tags déjà utilisés ; *Nouveau
  tag…* en crée un. Un tag qui ne diffère d’un existant que par la casse ou les accents reprend l’existant : la liste
  ne se remplit pas de doublons. Plus un **site** et des **notes** en Markdown.
- On choisit l’entreprise dans une **liste déroulante** (nom, nombre d’offres, catégorie, tags ; ★ pour une cible
  prioritaire), filtrée par texte, catégorie, cible prioritaire et tag ; les flèches ‹ › passent à la suivante. Sa
  fiche s’affiche en dessous, sur toute la largeur. La page *Offres* a aussi des filtres catégorie et tag ; la page
  d’une offre mène à la fiche entreprise, affiche directement son site et ses notes dans la colonne latérale, et signale
  les autres offres déjà vues chez cette même entreprise.

Les fiches sont dans **`/data/fiches-entreprises.json`**, jamais dans le dépôt, et comprises dans la sauvegarde.

## Carte (`g m`)

Un planisphère simple, sans rues ni tuiles, pour voir à quelle distance sont les offres : utile pour un VIE ou un
déménagement.

- **Point de départ** : cherchez une ville ou cliquez sur la carte. La carte s’ouvre sur une région d’environ 900 km
  autour de lui ; le zoom va du monde entier à quelques kilomètres. Les noms des villes s’affichent pour se repérer,
  les plus peuplées d’abord, plus nombreux à mesure qu’on zoome. Les cercles de distance (de 5 à 2000 km) et
  l’échelle s’adaptent au zoom.
- Chaque offre est placée **au centre de sa ville**, jamais à l’adresse exacte. Les points prennent la couleur du
  statut le plus avancé ; un chiffre indique plusieurs offres. Un clic ouvre une bulle avec la distance et le lien
  vers chaque offre. La liste *Du plus proche au plus loin* fait de même.
- **Rien n’est deviné** : un lieu vague (« Télétravail », « Île-de-France »), introuvable, ou ambigu (plusieurs villes
  de ce nom, comme Saint-Denis ou Brest ; plusieurs lieux, comme « Paris / Lyon ») reste **à placer**. Choisissez parmi
  les villes proposées, cherchez-en une ou cliquez sur la carte. Un département ou un pays écrit dans le lieu
  (« Valence (26) », « Munich, Allemagne ») sert à départager. Une ville au moins vingt fois plus peuplée que tous ses
  homonymes est retenue (Paris plutôt que Paris, Texas).
- Les distances sont **à vol d’oiseau** (formule de haversine), pas des trajets.
- Page *Offres* : filtre *À N km au plus* et tri par distance, une fois le point de départ choisi. Une offre non placée
  est exclue de ce filtre, jamais supposée proche.

En zoomant, le fond se précise : côtes et frontières fines, zones urbaines, limites des régions et départements,
fleuves, lacs et routes principales (Natural Earth au 1:10m, chargé à la demande). Ce n’est pas un plan : au-delà
d’une vingtaine de kilomètres de large, les tracés restent simplifiés et les rues n’y sont pas.

Tout est local : le fond de carte ([Natural Earth](https://www.naturalearthdata.com/), domaine public) et les villes de
plus de 1000 habitants ([GeoNames](https://www.geonames.org/), CC BY 4.0) sont embarquées dans l’image (les noms
affichés sur la carte : villes de plus de 10 000 habitants, plus de 2000 en France). Aucune requête
vers un service de cartes ou de géocodage. Le départ et les lieux placés à la main sont dans **`/data/carte.json`**,
compris dans la sauvegarde.

## Contacts et réseau (`g r`)

Un carnet pour les recruteurs, les personnes rencontrées en salon ou par le réseau, les anciens collègues.

- **Fiche** : nom (seul champ obligatoire), entreprise, fonction, e-mail, téléphone, lien (LinkedIn, site…), origine
  (« salon », « ancien collègue »…), notes en Markdown. Un champ vide reste vide : rien n’est deviné.
- **Échanges** : date, type (e-mail, téléphone, visio, rencontre, LinkedIn, autre) et résumé. Ils se lisent du plus
  récent au plus ancien.
- **À recontacter le** : une date de relance. Le contact apparaît alors dans l’agenda, la carte *À faire cette
  semaine* et l’export `.ics`. Noter un échange avec *Fait* efface la date.
- **Offres liées** : depuis la fiche du contact, ou depuis la carte *Contacts* de la page d’une offre (qui suggère en
  un clic les contacts déjà enregistrés chez la même entreprise, sans les lier automatiquement, et permet aussi d’en
  créer un pré-rempli).
- **E-mail, téléphone et lien** se copient en un clic ; le lien s’ouvre aussi dans un nouvel onglet. OpenPiston
  **n’écrit à personne** : il garde la trace de ce que vous avez fait ailleurs.

La liste se filtre par texte et par « à reprendre ». Tout est enregistré dans **`/data/contacts.json`**, jamais dans
le dépôt, et compris dans la sauvegarde. Ce sont des données personnelles de tiers : n’y mettez que ce qui vous sert
pour votre recherche.

## Messages (`g i`)

La page **Messages** centralise automatiquement les e-mails liés à vos candidatures (accusés de réception, convocations
d’entretien, tests techniques, réponses) en lisant un **libellé Gmail dédié** (ou n’importe quel dossier IMAP).

- **Lecture seule stricte** : OpenPiston utilise uniquement les commandes IMAP `EXAMINE` et `BODY.PEEK[]`. Aucun client
  SMTP n’existe dans le code : OpenPiston ne peut ni envoyer de mail, ni supprimer, ni déplacer, ni marquer vos mails
  comme lus dans Gmail.
- **Un seul libellé consulté** : vous choisissez librement le nom du libellé (par défaut `OpenPiston`, modifiable à
  volonté). Un guide pas-à-pas intégré dans la page explique comment créer le libellé dans Gmail, filtrer
  automatiquement vos candidatures (via l’alias `votreadresse+candidatures@gmail.com` : votre adresse Gmail habituelle, avec `+candidatures` avant
  le `@`) et créer un mot de passe
  d’application Google révocable en 1 clic.
- **Filtre Gmail généré** : le bouton *Générer le filtre Gmail* du guide produit un fichier à importer dans Gmail
  (*Paramètres → Filtres et adresses bloquées → Importer des filtres*). Il range dans le libellé les e-mails envoyés à
  votre alias `+candidatures` et ceux des entreprises que vous suivez, même envoyés à votre adresse habituelle. Les
  domaines viennent du site d’une fiche entreprise, de l’e-mail d’un contact ou d’un message déjà rattaché à une offre
  (jamais devinés à partir d’un nom) ; décochez ceux que vous ne voulez pas. Les plateformes de recrutement (Workday,
  Greenhouse, Lever…) sont en option. Pour mettre le filtre à jour, supprimez les anciens dans Gmail avant de
  réimporter : Gmail ajoute sans remplacer.
- **Texte brut anti-tracking** : les e-mails sont affichés en texte brut uniquement — aucun HTML ni image distante
  n’est chargé (pixels espions et scripts bloqués). Les liens visio (Meet, Teams, Zoom…) et les noms des pièces jointes
  sont signalés à titre indicatif.
- **Rattachement automatique conservateur** : chaque message est rattaché à l’offre correspondante (et au contact si son
  e-mail est connu) selon le contact, le domaine professionnel de l’expéditeur (hors webmails et ATS génériques) ou le
  nom de l’entreprise dans l’objet. En cas d’ambiguïté entre plusieurs offres actives, OpenPiston propose une *suggestion*
  à confirmer en 1 clic, et vous pouvez toujours rattacher ou détacher manuellement.
- **Intégration dans le dashboard** : les messages rattachés s’affichent aussi sur la fiche de l’offre correspondante,
  un compteur de non-lus apparaît dans la barre latérale et une carte *Messages* s’affiche dans la vue d’ensemble dès
  qu’un e-mail attend votre attention. Depuis chaque message : ajout 1 clic aux *Contacts* et ouverture des *Modèles de
  réponse*.
- **Stockage et sécurité** : les e-mails importés sont enregistrés dans **`/data/mails.json`** (inclus dans la
  sauvegarde `.zip`). Vos identifiants IMAP sont gardés séparément dans **`/data/imap.json`** (droits `0600`),
  **volontairement exclus des sauvegardes `.zip`** et jamais renvoyés au navigateur. La configuration peut aussi être
  fournie par variables d’environnement (`OPENPISTON_IMAP_USER`, `OPENPISTON_IMAP_PASSWORD`, `OPENPISTON_IMAP_HOST`,
  `OPENPISTON_IMAP_PORT`, `OPENPISTON_IMAP_FOLDER`, `OPENPISTON_IMAP_SYNCHRO_MINUTES`).

## Recherche globale (`Ctrl + K`)

`Ctrl + K` (`⌘ + K` sur Mac), le bouton *Rechercher…* du menu ou la loupe en haut de l’écran sur téléphone ouvrent
une palette qui cherche dans :

- les **offres** : poste, entreprise, lieu, contrat, remarques, motif d’écart, texte de l’annonce, notes de suivi,
  entretiens (interlocuteurs, préparation, compte rendu) ;
- les **messages** : objet, expéditeur, adresse e-mail, texte du message ;
- les **entreprises** : nom, alias, catégorie, tags, notes ;
- les **contacts** : nom, entreprise, fonction, e-mail, origine, notes, échanges ;
- les **questions d’entretien** : question, réponse préparée, entreprise ;
- les **modèles de messages** : titre, catégorie, tags, texte ;
- les **pièces annexes** : titre, nom de fichier, catégorie, notes ;
- les **sources de veille manuelle** : nom, URL, notes ;
- les **documents** : nom du CV ou de la lettre (ouvre l’éditeur s’il y a un `.tex`) ;
- les **pages** de l’application.

Sans accents ni casse ; tous les mots doivent apparaître, pas forcément dans le même champ. Les résultats dont le
titre correspond passent devant ; sinon, un extrait montre où le mot a été trouvé. Flèches pour choisir, Entrée pour
ouvrir, Échap pour fermer. La recherche se fait dans le navigateur, sur les données déjà affichées : aucune requête de
plus. Le raccourci `/` reste celui de la recherche dans la page *Offres*.

## Installer sur le téléphone

OpenPiston peut s’installer comme une application (icône sur l’écran d’accueil, plein écran, sans barre
d’adresse).

- **En HTTP** (accès par VPN sur `http://IP:8080`, le cas par défaut) : utilisez *Ajouter à l’écran d’accueil* dans le
  menu du navigateur (Safari : bouton Partager). L’icône et le plein écran fonctionnent ; le service worker, lui,
  n’est pas activé, car les navigateurs le réservent aux connexions sécurisées.
- **En HTTPS** (reverse proxy avec certificat, voir [l’installation](installation.md#4-accès-par-vpn-jamais-par-internet))
  : le navigateur propose *Installer l’application*, et l’interface (pas les données) est gardée en cache pour
  s’ouvrir plus vite.

Dans les deux cas, **aucune donnée n’est gardée sur le téléphone** : le service worker ne met jamais en cache les
réponses de `/api`. Sans réseau ou sans VPN, un écran *Serveur injoignable* le dit et propose de réessayer.

## Contrôles avant envoi

La page *Vérification avant envoi* affiche des contrôles automatiques, relus à chaque ouverture, à titre indicatif :

- *à corriger* : pas de CV rattaché, PDF manquant, texte de modèle oublié (`XXX`, `TODO`, `[Poste]`…), lettre qui
  cite l’entreprise d’une autre offre (sauf les entreprises citées dans `profil.md`) ;
- *à vérifier* : `.tex` modifié après son PDF, document de plus d’une page, lettre qui ne cite pas l’entreprise,
  lettre de plus de 450 mots, lettre datée de plus de 14 jours (`\today` est accepté), e-mail ou téléphone de
  `profil.md` absent du CV.

Rien n’est corrigé tout seul ; les textes sont lus dans les `.tex`, le nombre de pages dans les PDF.

## Données et sauvegarde (`g b`)


- **Télécharger la sauvegarde** : un `.zip` avec `suivi.json`, `offres.json`, `contacts.json`, `infos.json`,
  `entreprises.json`, `fiches-entreprises.json`, `questions.json`, `modeles.json`, `pieces.json`, `mails.json`,
  `carte.json`, `checklist.json`, `sources.json`, les CV importés (`cv/`), les pièces annexes (`pieces/`) et un manifeste.
  Le dépôt n’y est pas (il est sur GitHub), ni les copies automatiques, **ni vos identifiants IMAP (`imap.json`)** afin
  qu’aucun mot de passe d’application ne sorte dans une archive. Il contient vos notes, vos contacts et vos coordonnées :
  gardez-le en lieu sûr.
- **Restaurer** : choisissez un `.zip` fait par OpenPiston, confirmez. Tout est vérifié avant de toucher à `/data`
  (zip intact, manifeste, JSON lisibles, PDF valides) ; seuls les fichiers de la liste ci-dessus sont repris, tout
  autre chemin du zip est ignoré. L’état actuel est d’abord copié dans
  `/data/sauvegardes/avant-restauration-AAAA-MM-JJ-HHMMSS.zip` (10 gardées) : pour annuler, téléchargez cette copie
  depuis la même page et restaurez-la. Un fichier absent de la sauvegarde est retiré (la sauvegarde décrit un état
  complet). 120 Mo au plus.
- **Copies automatiques** : la liste des copies du suivi (une par jour de modification) et des copies d’avant
  restauration, téléchargeables.
