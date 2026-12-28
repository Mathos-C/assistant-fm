# Assistant FM

Aide à la forgemagie pour Dofus Unity : lecture de l'écran, conseils rune par rune, étude de l'HDV, prix des runes et suivi des gains.

- L'appli regarde seulement l'image de l'écran partagé. Elle ne clique jamais et ne touche pas au jeu.
- Prix, historique et réglages restent dans le navigateur. Rien n'est envoyé.
- Les données des items et des runes viennent de [DofusDB](https://dofusdb.fr) et sont vérifiées chaque semaine.
- Chances et pertes des runes : règles trouvées par [DoFocus](https://dofocus.fr) à partir de 225 896 clics filmés, publiées sous sa vidéo « J'ai CRACKÉ le secret de la forgemagie DOFUS ». Les exos et l'ordre des pertes suivent son simulateur. Ankama ne l'a pas confirmée ; l'appli la corrige avec tes propres essais.
- Images des équipements et des runes : © Ankama, récupérées via [DofusDB](https://dofusdb.fr) et réduites. Projet de fan, sans lien avec Ankama.
- Chaque jour, les items qui reviennent dans les derniers stuffs publics de [DofusDB](https://dofusdb.fr) et [DofusRoom](https://www.dofusroom.com) sont repérés (totaux seulement, sans auteur). Ce repérage ne compte pas dans le classement.
- Les changements annoncés par la version bêta du jeu sont repérés en comparant les deux versions de DofusDB.

Projet de fan, sans lien avec Ankama.

Polices : Lilita One et Nunito Sans (licence SIL Open Font).

Construire : `npm ci --ignore-scripts && node build.js`, puis ouvrir `dist/index.html`.
Tests : `node --test test/*.test.js` (les autres scripts de `test/` demandent des captures d'écran, non publiées).
