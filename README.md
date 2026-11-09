# Soundboard

Une soundboard qui tourne en local, dans ton navigateur. Tes sons restent sur ta machine : ils sont enregistrés dans le navigateur (IndexedDB), rien n'est envoyé nulle part.

## Fonctions

- Ajout de sons par glisser-déposer ou sélecteur de fichiers (MP3, WAV, OGG, M4A, FLAC, WebM).
- Un pad par son, avec forme d'onde, barre de progression et halo pendant la lecture.
- Raccourcis clavier par pad (attribués automatiquement, modifiables) ; `Échap` arrête tout.
- Réglages par pad : nom, couleur, volume, lecture en boucle (un second appui arrête).
- Volume général, mode « superposer les sons » ou « un seul son à la fois ».
- Choix de la sortie audio (Chrome / Edge) pour envoyer la soundboard vers un câble audio virtuel, Discord, OBS, etc.
- Sons de démo générés sur place pour essayer tout de suite.
- Onglet Voix : le micro est modifié en direct (hauteur, écho, robot, téléphone, radio). La voix sort sur le même périphérique que les sons. Un casque évite que les haut-parleurs reviennent dans le micro.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvre http://127.0.0.1:47821.

Pour une version de production : `npm run build && npm run preview` (même port).

## Application de bureau (Electron)

La même soundboard existe sous forme de fenêtre dédiée, sans navigateur ni serveur à lancer.

```bash
npm install
npm run app          # ouvre la fenêtre directement
npm run dist:win     # crée l'installateur et release/Soundboard-1.2.0-portable.exe
npm run dist:linux   # crée un AppImage (à lancer sous Linux)
npm run dist:mac     # crée un .dmg (à lancer sous macOS)
```

Chaque exécutable se compile de préférence sur le système visé. Les sons sont stockés dans le dossier de données de l'application (par exemple `%APPDATA%\Soundboard` sous Windows). Le sélecteur de sortie audio liste les périphériques directement dans les réglages ; l'accès au micro n'est demandé que pour obtenir leurs noms et n'est jamais utilisé pour enregistrer.

Dans l'application, les raccourcis des pads marchent aussi quand la fenêtre n'est pas au premier plan (jeu, Discord, navigateur). C'est activé par défaut et se coupe dans les réglages. Une touche seule est alors captée dans toutes les applications : pour continuer à taper cette lettre, choisis plutôt Ctrl ou Alt plus la touche. Les raccourcis sont suspendus pendant l'édition d'un pad. Dans le navigateur, ils ne marchent que lorsque la page est au premier plan.

## Technique

Vite, React, TypeScript, Tailwind CSS v4, shadcn/ui. Lecture via l'API Web Audio (`AudioBufferSourceNode`) pour une latence minimale ; les fichiers sont décodés une fois puis gardés en mémoire.

- `src/lib/engine.ts` : moteur audio (lecture, arrêt avec fondu, volumes, sortie).
- `src/lib/db.ts` : stockage IndexedDB.
- `src/lib/demo.ts` : synthèse des sons de démo.
- `src/components/` : pads, éditeur de pad, réglages.
- `electron/main.cjs` : fenêtre de l'application et raccourcis globaux.
- `electron/preload.cjs` : pont entre la fenêtre et les raccourcis système.

Les sons sont liés au navigateur et à l'adresse utilisés : changer de navigateur ou de port repart d'une soundboard vide.
