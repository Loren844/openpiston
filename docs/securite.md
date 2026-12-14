# Sécurité

OpenPiston contient votre recherche d’emploi : notes, coordonnées, lettres. Il est conçu pour une seule personne, sur
un réseau local.

## Ce qu’OpenPiston ne fait jamais

- **Envoyer une candidature ou un message** à un recruteur. Il suit et affiche, c’est tout.
- **Inventer une donnée.** Un champ absent s’affiche « non indiqué » ; aucune valeur par défaut ne se fait passer pour
  une information lue.
- **Appeler un service extérieur** : pas de télémétrie, pas de police ni de script chargé depuis un CDN, pas de
  téléchargement des liens de CV. Tout est servi par le conteneur.
- **Pousser sur GitHub tout seul.** L’éditeur fait des commits locaux ; l’envoi est un bouton, désactivé par défaut.
- **Garder vos données sur l’appareil.** Le service worker (application installée en HTTPS) ne met en cache que
  l’interface, jamais les réponses de `/api`.
- **S’exposer sur Internet.** Gardez-le derrière votre réseau local ou un VPN : ne redirigez pas son port depuis votre
  box, n’utilisez pas de service de relais public.

## Mesures en place


- Mot de passe unique lu dans `OPENPISTON_PASSWORD` ; le conteneur refuse de démarrer s’il est absent ou trop court.
- Cookie de session signé (HMAC-SHA256), `HttpOnly`, `SameSite=Strict`, 30 jours (`OPENPISTON_SESSION_DAYS`) ; 5 essais ratés en 15 min bloquent l’adresse.
- Les requêtes d’écriture d’une autre origine sont refusées ; en-têtes CSP stricts (`default-src 'self'`), pas d’iframe.
- Les PDF sont servis par identifiant, jamais par chemin ; les liens symboliques qui sortent du dépôt sont refusés.
- Conteneur non root, système de fichiers en lecture seule (sauf `/data`, `/repo` et `/tmp`), aucune capacité Linux.
- Le jeton GitHub n’est jamais écrit sur disque ni passé en ligne de commande : un assistant d’identification déclaré
  dans l’environnement de git le lit dans `GIT_TOKEN` au moment du clone ou du `pull`. Il est masqué dans les messages d’erreur. `OPENPISTON_GIT_URL` doit être en `https://` et sans identifiant (sinon le conteneur refuse de
  démarrer), pour que le jeton ne finisse jamais dans `.git/config`.
- **Compilation LaTeX isolée** : un dossier temporaire neuf par compilation, `-no-shell-escape` (aucune commande
  système), `openin_any=p` / `openout_any=p` (aucune lecture ni écriture par chemin absolu ou `..`), un
  environnement minimal (ni jeton ni mot de passe), 30 s au plus, une compilation à la fois. Seuls `profil.md` et
  les `.tex` de `cv/` et `lettres/` s’ouvrent dans l’éditeur.
- **Contacts** : ce sont des données personnelles de tiers. Elles restent dans `/data/contacts.json` (droits `0600`),
  ne vont jamais dans le dépôt, et ne servent qu’à vous : aucun envoi, aucun enrichissement automatique. Les champs
  sont vérifiés (format d’e-mail, de téléphone, liens `http(s)://` sans identifiant) et le fichier n’est jamais écrasé
  s’il devient illisible (lecture seule jusqu’à correction).
- **Fiches d’entreprise, questions d’entretien, carte** : `/data/fiches-entreprises.json`, `/data/questions.json` et
  `/data/carte.json`, mêmes règles (droits `0600`, écriture atomique, lecture seule si un fichier devient illisible,
  champs vérifiés, liens `http(s)://` sans identifiant). Le site d’une entreprise n’est jamais chargé, seulement
  affiché en lien.
- **Carte sans service extérieur** : le fond de carte (Natural Earth) est servi par le conteneur et les villes
  (GeoNames) sont lues sur place, dans un fichier préparé à la construction de l’image. Aucune tuile, aucun géocodeur
  en ligne : le lieu des offres et votre point de départ ne quittent jamais le serveur.
- Les PDF importés sont vérifiés (`%PDF-`), limités à 10 Mo, rangés sous un identifiant aléatoire dans `/data/cv/`
  (le nom d’origine n’est jamais un chemin). Les liens de CV n’acceptent que `http(s)://`, sans identifiant.
- Restauration : zip lu par le serveur lui-même (pas de chiffrement, de zip64 ni de méthode exotique ; CRC et tailles
  vérifiés, décompression plafonnée), liste fermée de noms de fichiers, aucun chemin pris dans le zip, préparation
  dans un dossier temporaire puis échange par renommage.
- **Abonnement calendrier** (désactivé tant que vous ne créez pas le lien) : la seule adresse servie sans mot de passe,
  `/api/abonnement/<jeton>.ics`, en lecture, et uniquement l’agenda. Jeton aléatoire de 256 bits comparé en temps
  constant, régénérable (l’ancien cesse aussitôt de marcher) ou désactivable ; 20 essais ratés en 15 min bloquent
  l’adresse. Le jeton est dans `/data/calendrier.json` (droits `0600`) et, comme `imap.json`, n’entre jamais dans les
  sauvegardes `.zip`. C’est le téléphone qui va chercher le flux : aucun service de calendrier en ligne n’est appelé.
- Seuls échanges réseau sortants : `git fetch` vers GitHub, et `git push` si vous cliquez sur *Envoyer sur GitHub*
  (désactivé par défaut). TeX Live est dans l’image : la compilation ne télécharge rien. L’image est téléchargée par
  Docker, pas par l’application.

## Signaler une faille

Utilisez le signalement privé de GitHub (onglet *Security → Report a vulnerability* du dépôt). S’il n’est pas
disponible, ouvrez une issue qui demande un contact, sans détail sur la faille. Ne joignez jamais de données
personnelles réelles.
