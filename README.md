# Assistant FM

Aide à la forgemagie pour Dofus Unity : lecture de l'écran, conseils rune par rune, étude de l'HDV, prix des runes et suivi des gains.

- L'appli regarde seulement l'image de l'écran partagé. Elle ne clique jamais et ne touche pas au jeu.
- Prix, historique et réglages restent dans le navigateur. Rien n'est envoyé.
- Les données des items et des runes viennent de [DofusDB](https://dofusdb.fr) et sont vérifiées chaque semaine.
- Les items les plus portés sont comptés chaque jour dans les builds publics de [DofusRoom](https://www.dofusroom.com) (totaux seulement).
- Les changements annoncés par la version bêta du jeu sont repérés en comparant les deux versions de DofusDB.
- Le coût de fabrication est calculé à partir des recettes et des prix relevés par le joueur.

Projet de fan, sans lien avec Ankama.

Construire : `npm ci --ignore-scripts && node build.js`, puis ouvrir `dist/index.html`.
Tests : `node --test test/*.test.js` (les autres scripts de `test/` demandent des captures d'écran, non publiées).
