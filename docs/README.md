# Organiser et ajouter des documents

Chaque sous-dossier de `docs/` est une catégorie affichée dans les archives. Le fichier `docs/index.json` associe le nom du dossier à ses fichiers JSON :

```json
{
  "t-master": [
    "IAR-OBS-001.json",
    "IAR-IT-004.json"
  ]
}
```

Pour ajouter une catégorie, crée par exemple `docs/t-master/`, puis ajoute une clé `"t-master"` au manifeste avec la liste de ses fichiers. Les dossiers `public/` et `private/` ne sont pas nécessaires : l'accès dépend du mot de passe de chaque document.

Format d'un document :

```json
{
  "password": "",
  "placeholder": "Saisir le code d'accès",
  "note": "Note facultative affichée avant le texte.",
  "text": [
    "Titre et première partie du document",
    "Deuxième partie du document"
  ]
}
```

`note` est facultatif et doit être du texte. Chaque élément de `text` est affiché comme un paragraphe ; les retours à la ligne s'écrivent `\n`. Un mot de passe vide rend le document accessible sans saisie ; un mot de passe non vide affiche une demande pour ce document. Dans chaque catégorie, les documents sans mot de passe apparaissent d'abord.

`placeholder` est facultatif et remplace le texte indicatif du champ de mot de passe. Il ne doit pas contenir le mot de passe lui-même.

Ouvre le site avec un serveur web local, par exemple `python -m http.server` à la racine du projet. Les mots de passe JSON sont visibles côté navigateur : ils conviennent à l'accès narratif de l'ARG, pas à la protection de documents réellement confidentiels.
