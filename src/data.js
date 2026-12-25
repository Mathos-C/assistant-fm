// Source : DofusDB. Poids par point et runes de chaque caractéristique.
const STATS = {
"Force": {
"w": 1,
"runes": [
[
"Fo",
1
],
[
"Pa Fo",
3
],
[
"Ra Fo",
10
]
]
},
"Sagesse": {
"w": 3,
"runes": [
[
"Sa",
1
],
[
"Pa Sa",
3
],
[
"Ra Sa",
10
]
]
},
"Intelligence": {
"w": 1,
"runes": [
[
"Ine",
1
],
[
"Pa Ine",
3
],
[
"Ra Ine",
10
]
]
},
"Vitalité": {
"w": 0.2,
"runes": [
[
"Vi",
5
],
[
"Pa Vi",
15
],
[
"Ra Vi",
50
]
]
},
"Agilité": {
"w": 1,
"runes": [
[
"Age",
1
],
[
"Pa Age",
3
],
[
"Ra Age",
10
]
]
},
"Chance": {
"w": 1,
"runes": [
[
"Cha",
1
],
[
"Pa Cha",
3
],
[
"Ra Cha",
10
]
]
},
"PA": {
"w": 100,
"runes": [
[
"Ga Pa",
1
]
]
},
"PM": {
"w": 90,
"runes": [
[
"Ga Pme",
1
]
]
},
"% Critique": {
"w": 10,
"runes": [
[
"Cri",
1
]
]
},
"Soins": {
"w": 10,
"runes": [
[
"So",
1
],
[
"Pa So",
3
]
]
},
"Dommages": {
"w": 20,
"runes": [
[
"Do",
1
]
]
},
"Puissance": {
"w": 2,
"runes": [
[
"Pui",
1
],
[
"Pa Pui",
3
],
[
"Ra Pui",
10
]
]
},
"Dommages Renvoyés": {
"w": 5,
"runes": [
[
"Do Ren",
1
],
[
"Pa Do Ren",
3
]
]
},
"Portée": {
"w": 51,
"runes": [
[
"Po",
1
]
]
},
"Invocations": {
"w": 30,
"runes": [
[
"Invo",
1
]
]
},
"Pods": {
"w": 0.25,
"runes": [
[
"Pod",
10
],
[
"Pa Pod",
30
],
[
"Ra Pod",
100
]
]
},
"Dommages Pièges": {
"w": 5,
"runes": [
[
"Do Pi",
1
],
[
"Pa Do Pi",
3
]
]
},
"Puissance Pièges": {
"w": 2,
"runes": [
[
"Per Pi",
1
],
[
"Pa Per Pi",
3
],
[
"Ra Per Pi",
10
]
]
},
"Initiative": {
"w": 0.1,
"runes": [
[
"Ini",
10
],
[
"Pa Ini",
30
],
[
"Ra Ini",
100
]
]
},
"Prospection": {
"w": 3,
"runes": [
[
"Prospe",
1
],
[
"Pa Prospe",
3
]
]
},
"Résistances Feu": {
"w": 2,
"runes": [
[
"Ré Feu",
1
],
[
"Pa Ré Feu",
3
],
[
"Ra Ré Feu",
10
]
]
},
"Résistances Air": {
"w": 2,
"runes": [
[
"Ré Air",
1
],
[
"Pa Ré Air",
3
],
[
"Ra Ré Air",
10
]
]
},
"Résistances Eau": {
"w": 2,
"runes": [
[
"Ré Eau",
1
],
[
"Pa Ré Eau",
3
],
[
"Ra Ré Eau",
10
]
]
},
"Résistances Terre": {
"w": 2,
"runes": [
[
"Ré Terre",
1
],
[
"Pa Ré Terre",
3
],
[
"Ra Ré Terre",
10
]
]
},
"Résistances Neutre": {
"w": 2,
"runes": [
[
"Ré Neutre",
1
],
[
"Pa Ré Neutre",
3
],
[
"Ra Ré Neutre",
10
]
]
},
"% Résistance Feu": {
"w": 6,
"runes": [
[
"Ré Per Feu",
1
]
]
},
"% Résistance Air": {
"w": 6,
"runes": [
[
"Ré Per Air",
1
]
]
},
"% Résistance Terre": {
"w": 6,
"runes": [
[
"Ré Per Terre",
1
]
]
},
"% Résistance Neutre": {
"w": 6,
"runes": [
[
"Ré Per Neutre",
1
]
]
},
"% Résistance Eau": {
"w": 6,
"runes": [
[
"Ré Per Eau",
1
]
]
},
"Fuite": {
"w": 4,
"runes": [
[
"Fui",
1
],
[
"Pa Fui",
3
]
]
},
"Tacle": {
"w": 4,
"runes": [
[
"Tac",
1
],
[
"Pa Tac",
3
]
]
},
"Esquive PA": {
"w": 7,
"runes": [
[
"Ré Pa",
1
],
[
"Pa Ré Pa",
3
]
]
},
"Esquive PM": {
"w": 7,
"runes": [
[
"Ré Pme",
1
],
[
"Pa Ré Pme",
3
]
]
},
"Retrait PA": {
"w": 7,
"runes": [
[
"Ret Pa",
1
],
[
"Pa Ret Pa",
3
]
]
},
"Retrait PM": {
"w": 7,
"runes": [
[
"Ret Pme",
1
],
[
"Pa Ret Pme",
3
]
]
},
"Dommages Poussée": {
"w": 5,
"runes": [
[
"Do Pou",
1
],
[
"Pa Do Pou",
3
],
[
"Ra Do Pou",
10
]
]
},
"Résistances Poussée": {
"w": 2,
"runes": [
[
"Ré Pou",
1
],
[
"Pa Ré Pou",
3
],
[
"Ra Ré Pou",
10
]
]
},
"Dommages Critiques": {
"w": 5,
"runes": [
[
"Do Cri",
1
],
[
"Pa Do Cri",
3
]
]
},
"Résistances Critiques": {
"w": 2,
"runes": [
[
"Ré Cri",
1
],
[
"Pa Ré Cri",
3
],
[
"Ra Ré Cri",
10
]
]
},
"Dommages Terre": {
"w": 5,
"runes": [
[
"Do Terre",
1
],
[
"Pa Do Terre",
3
]
]
},
"Dommages Feu": {
"w": 5,
"runes": [
[
"Do Feu",
1
],
[
"Pa Do Feu",
3
]
]
},
"Dommages Eau": {
"w": 5,
"runes": [
[
"Do Eau",
1
],
[
"Pa Do Eau",
3
]
]
},
"Dommages Air": {
"w": 5,
"runes": [
[
"Do Air",
1
],
[
"Pa Do Air",
3
]
]
},
"Dommages Neutre": {
"w": 5,
"runes": [
[
"Do Neutre",
1
],
[
"Pa Do Neutre",
3
]
]
},
"% Dommages mêlée": {
"w": 15,
"runes": [
[
"Do Per Mé",
1
]
]
},
"% Dommages distance": {
"w": 15,
"runes": [
[
"Do Per Di",
1
]
]
},
"% Dommages d'armes": {
"w": 15,
"runes": [
[
"Do Per Ar",
1
]
]
},
"% Dommages aux sorts": {
"w": 15,
"runes": [
[
"Do Per So",
1
]
]
},
"% Résistance mêlée": {
"w": 10,
"runes": [
[
"Ré Per Mé",
1
]
]
},
"% Résistance distance": {
"w": 10,
"runes": [
[
"Ré Per Di",
1
]
]
},
"Arme de chasse": {
"w": 5,
"unique": true,
"runes": [
[
"Chasse",
1
]
]
}
};
if (typeof module !== "undefined") module.exports = { STATS };
