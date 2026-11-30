# ElasticMotion Studio

Studio d'animation de **typographie élastique** pour After Effects : tu tires les lettres à la souris, elles s'étirent, rebondissent et se déforment comme du caoutchouc, puis tout part dans After Effects en **calques de forme vectoriels** (toutes les déformations sont gardées, image par image).

![ElasticMotion Studio](docs/images/elasticmotion-studio.png)

---

## 1 · Installation (une seule fois)

1. Installe **Node.js** (version LTS) : https://nodejs.org/fr/download
2. Télécharge ce dépôt : bouton vert **Code › Download ZIP**, puis décompresse-le.
3. Double-clique sur le lanceur :
   - Mac : **`Lancer ElasticMotion (Mac).command`**
     *(la première fois : clic droit › Ouvrir, puis « Ouvrir » — macOS demande une confirmation)*
   - PC : **`Lancer ElasticMotion (PC).bat`**

La première ouverture installe ce qu'il faut (environ une minute). Le Studio s'ouvre ensuite tout seul dans le navigateur, sur **http://localhost:3000**.
Laisse la fenêtre du terminal ouverte pendant que tu travailles ; ferme-la pour arrêter le Studio.

> Développeur ? `npm install` puis `npm run dev`.

### Le panneau After Effects (facultatif)

Copie **`after-effects/ElasticMotion_Studio.jsx`** dans le dossier des panneaux d'AE :

- Mac : `~/Library/Preferences/Adobe/After Effects/<version>/Scripts/ScriptUI Panels/`
- PC : `C:\Program Files\Adobe\Adobe After Effects <version>\Support Files\Scripts\ScriptUI Panels\`

Redémarre AE : il apparaît dans **Fenêtre › ElasticMotion_Studio.jsx**.

Dans AE, active aussi : **Préférences › Scripts et expressions › « Autoriser les scripts à écrire des fichiers et à accéder au réseau »**.

---

## 2 · Tuto : animer un texte

1. Dans **Votre texte**, tape ton mot (ou clique un exemple : ELASTIC, MOTION…).
2. Choisis la police, la couleur, l'interlettrage.
3. À droite, prends un **préréglage** (Caoutchouc, Gelée & Vague, Ressort sec, Fluide lourd) et ajuste la tension, le rebond, la courbure…
4. Sur la scène, **attrape une lettre** (ou utilise le *Cercle Main* pour pousser plusieurs lettres) : elle s'étire et revient en rebondissant.
5. Pour garder ton geste : **Enregistrer** (ou *Armer au clic*), fais ton mouvement, puis **Lire** pour le revoir.

## 3 · Tuto : prendre des calques d'After Effects

Le Studio peut récupérer **du texte, des calques de forme ou n'importe quels calques sélectionnés** : tout est converti en **vecteurs purs** (le texte devient des contours) et placé **exactement à la même position** que dans ta compo (le cadre vert pointillé = ta compo AE).

- **Sur Mac, avec AE ouvert** : sélectionne tes calques dans AE, puis clique **« Récupérer d'AE »** en haut du Studio.
- **Avec le panneau** : sélectionne tes calques, puis **« Envoyer la sélection au Studio »** dans le panneau.

## 4 · Tuto : renvoyer l'animation dans After Effects

- **Envoyer dans AE** (bouton vert, Mac) : l'animation est créée directement dans AE.
  Si les calques venaient d'une compo, ils reviennent **dans la même compo, juste au-dessus des originaux** (qui sont masqués), au temps de la tête de lecture.
- **Options d'export** : choisir *compo d'origine* ou *nouvelle compo*, la taille et les FPS, le cache (matte), le fond…
  Sur PC : télécharge le **.jsx** et lance-le dans AE (**Fichier › Scripts › Exécuter un fichier de script…**).

Chaque lettre ou forme devient un **calque de forme** dont le tracé est animé image par image : aucune dépendance, aucun plugin.

---

## Dépannage

| Problème | Solution |
|---|---|
| Rien ne s'ouvre en double-cliquant `index.html` | Normal : il faut passer par le lanceur (le Studio a besoin de son petit serveur local). |
| « After Effects n'a pas pu répondre » | Active la préférence AE « Autoriser les scripts à écrire des fichiers… ». |
| « macOS bloque le contrôle d'After Effects » | Réglages Système › Confidentialité et sécurité › Automatisation : autorise le Terminal à contrôler After Effects. |
| Le bouton « Envoyer dans AE » est grisé | AE n'est pas ouvert (pastille grise), ou tu es sur PC : utilise le .jsx. |
