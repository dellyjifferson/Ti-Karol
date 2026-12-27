# Ti Karol

Application web de gestion de l'entreprise Ti Karol : ventes, production, stocks, livraisons, revendeurs, finances et rapports. L'interface est en français et les montants sont affichés en HTG.

## Utilisation

L'application est écrite en HTML, CSS et JavaScript sans étape de compilation ni dépendance à installer.

1. Installer Python 3 si nécessaire.
2. À la racine du projet, lancer `python3 -m http.server 8000`.
3. Ouvrir <http://localhost:8000>.

La première ouverture crée un espace de travail vide. Les réglages initiaux sont : objectif quotidien de 1 500 unités, prix unitaire de 14 HTG, coût de production de 7,5 HTG et seuil d'alerte de 300 unités. Les ventes, livraisons, productions, mouvements de stock et revendeurs commencent à zéro.

## Données, sauvegarde et réinitialisation

Les données sont enregistrées dans le `localStorage` du navigateur sous la clé `tiKarolV3`. Elles restent sur le même appareil et dans le même navigateur; elles ne sont pas synchronisées entre appareils.

Dans **Paramètres → Sauvegarde et données** :

- **Exporter la sauvegarde (JSON)** télécharge toutes les données et tous les réglages.
- **Importer une sauvegarde JSON** remplace les données actuelles après confirmation. Exportez les données actuelles avant l'import si vous voulez les conserver.
- **Remettre les chiffres à zéro** efface ventes, livraisons, production et mouvements de stock, tout en conservant revendeurs et réglages.
- **Tout effacer** remet également les revendeurs et les réglages à leur état initial et supprime les copies locales de données illisibles.

Chaque effacement demande confirmation. Si les données enregistrées sont illisibles ou invalides, une copie brute est conservée dans une autre clé `localStorage` et un avertissement est affiché avant le démarrage avec des chiffres à zéro. Un échec de lecture ou d'enregistrement local est signalé.

## Application mobile et mode hors ligne

L'interface s'adapte aux téléphones, avec une navigation en bas, des tableaux transformés en cartes et des contrôles conçus pour les écrans tactiles. Les dates sont enregistrées selon le calendrier local de l'appareil.

La PWA met en cache l'application et ses bibliothèques locales (Chart.js 4.4.7 et Lucide 0.468.0). Pour installer et utiliser l'application hors ligne :

1. Publier les fichiers du projet sur un hébergement HTTPS, par exemple GitHub Pages.
2. Visiter l'adresse publiée une première fois avec une connexion.
3. Utiliser **Installer l'application** ou **Ajouter à l'écran d'accueil** dans le navigateur.

Le serveur de développement `localhost` convient aussi aux essais du service worker. L'ouverture directe du fichier `index.html` (`file://`) ne permet pas l'installation ni le service worker. Après une modification des fichiers précachés, incrémenter `CACHE_NAME` dans `sw.js` afin que le navigateur crée un nouveau cache.

Les icônes PWA et Apple sont générées depuis le logo optimisé `images/ti-karol-logo.png`.

## Limitations

Les données résident sur un seul navigateur et peuvent être supprimées par l'utilisateur ou le système. Exportez régulièrement une sauvegarde JSON et conservez-la dans un emplacement sûr. Le partage d'équipe et la synchronisation nécessiteraient un serveur, ce qui n'est pas inclus.
