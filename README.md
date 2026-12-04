# BREACH PROTOCOL — Défi Cyber Escape Room 3D

> **Nuit de l'Info — AMAN Technologies Cyber Escape Challenge** (`operation-office-breach`)  
> Une simulation interactive d'investigation numérique, d'exploitation contrôlée et de remédiation réseau en **3D temps réel (WebGL / Three.js)**.

---

## 1. Contexte du Défi

Dans le cadre du défi cybersécurité **AMAN Technologies** lors de la **Nuit de l'Info**, ce projet plonge le participant dans un scénario réaliste de **compromission interne (*insider threat*)** au sein de l'entreprise fictive **Nexora / AMAN Technologies**.

Lors d'une intrusion nocturne filmée par les caméras de surveillance, un attaquant a :
1. Exfiltré des accès privilégiés à partir du secteur **Finance** ;
2. Implanté un hôte fantôme (`GHOST-NODE` — `10.20.40.99`, MAC `DE:AD:BE:EF:09:99`) sur le réseau interne **IT / NOC** et verrouillé les accès ;
3. Modifié physiquement le câblage d'une baie de brassage en **Salle Serveur** en insérant un câble rouge de contournement (*bypass*) vers le routeur cœur afin d'éviter le pare-feu et d'exfiltrer des données sensibles en TLSv1.3 vers un serveur Command & Control (C2) externe (`185.199.110.53:8443`).

Le joueur incarne un intervenant en réponse à incident enfermé dans le complexe (`24,2 m × 6,4 m`). Il dispose de **15 minutes** pour progresser à travers **3 salles sécurisées**, reconstituer la chaîne d'attaque, corriger la faille physique et logique, assembler le flag final (`JUSTICE-LEAGUE{...}`) et déverrouiller la sortie de secours.

---

## 2. Objectifs Pédagogiques & Compétences Mobilisées

Ce *Serious Game* combine plusieurs disciplines clés de la cybersécurité dans un environnement accessible directement depuis un navigateur web :

- **Cryptanalyse classique :** déchiffrement de messages par substitution monoalphabétique (chiffre de César **ROT-7** et **ROT-5**) à l'aide d'un utilitaire mobile intégré (*CipherNote*).
- **Corrélation physique ↔ numérique :** exploitation d'indices matériels dans l'environnement 3D (ticket de compteuse de billets, coffre-fort à digicode, tiroirs, tableau blanc, matériel confisqué, caméras CCTV).
- **Sécurité Web — OWASP A01 (*Broken Access Control / IDOR*) :** identification et exploitation d'une référence directe non sécurisée à un objet (`?emp_id=104` → `emp_id=101`) dans un portail interne de finance.
- **Rétro-ingénierie (*Reverse Engineering*) :** analyse statique d'un binaire ELF 64 bits (`/home/sysadmin/apps/nexora_ops`) via **Ghidra / IDA** simulé (décompilation C, assembleur x86-64 `check_login`, `strings`, `objdump`) afin d'extraire des identifiants codés en dur (`strcmp`).
- **Reconnaissance & Pivot Linux :** utilisation d'un terminal Kali Linux simulé (`ip a`, `ping`, `netstat`, `nmap`, `ftp`, `ssh`, `grep`, `cat`) pour remonter une piste latérale jusqu'aux journaux d'authentification (`auth_audit.log`).
- **Défense Réseau (Couches OSI 1 à 4) :**
  - **Couche 1 (Physique) :** inspection tactile en 3D des ports RJ45 d'une baie serveur et rebranchement du câble rouge saboté vers le pare-feu ;
  - **Couche 2 (Liaison) :** mise en miroir de port (**SPAN Port Mirroring**) sur le switch `SW-DIST-01` (port `Gi0/7`) ;
  - **Couches 3/4 (Réseau & Transport) :** création d'une règle de filtrage **ACL `DENY`** sur le pare-feu `FW-EDGE-01` pour stopper l'exfiltration vers le C2.

---

## 3. Parcours & Architecture des 3 Salles

### Salle 1 — Bureau Finance (`X ∈ [-12, -4]`)
- **Ambiance :** parquet, murs en béton blanc avec plinthes, éclairage allumé par défaut, lampe de bureau activable et dalle néon subtilement vacillante.
- **Objets interactifs :**
  - **Poubelle (`r1_trash`) & Tiroir (`r1_drawer`) :** révèlent l'indice de décalage **ROT-7** et le mot de passe chiffré de l'analyste `e.kamel` (`Lzjyvd2026!`) avec bouton de copie vers le presse-papier interne.
  - **Smartphone (`r1_phone` — *CipherNote*) :** outil interactif de chiffrement/déchiffrement César (`-N` / `+N`) permettant de décoder `Lzjyvd2026!` en `Escrow2026!`.
  - **Compteuse de billets Carnation CR7 (`r1_moneyCounter`) & Coffre-fort (`r1_safe`) :** le reçu indique le PIN de lot `4820`, qui déverrouille la porte articulée du coffre et expose la fiche du portail de trésorerie (`emp_id=104`, note d'override `emp_id=101`).
  - **Poste Windows 11 (`r1_pc`) :** simulation de bureau avec écran de verrouillage, **Notepad** (`portal_creds.txt`, `audit_memo_rot5.txt`, `scratchpad.txt`), **Explorateur de fichiers**, **Corbeille** et **Microsoft Edge**. La modification du paramètre d'URL `?emp_id=101` dans le portail financier exploite la vulnérabilité **IDOR** et révèle le code d'accès IT **`BR3ACH`** pour ouvrir la **Porte 1**.

### Salle 2 — Département IT / NOC & Contrôle Sécurité (`X ∈ [-4, +4]`)
- **Ambiance :** dalles techniques sombres, pupitre NOC incurvé à 3 écrans, poste de supervision, éclairage **éteint par défaut** (interrupteur mural lumineux activable à tout moment).
- **Objets interactifs :**
  - **Tableau blanc (`r2_whiteboard`) :** fournit les identifiants du poste Linux (`sysadmin` / `RootKit42?`) et le sous-réseau `10.20.40.x`.
  - **Mur de vidéosurveillance (`r2_cctv`) :** lecteur interactif à 4 caméras (`CAM-01` à `CAM-04`) retraçant l'intrusion de `22:09` à `22:15` (câble rouge introduit en Salle 3).
  - **Armoire matérielle (`r2_cabinet`) :** tiroir coulissant contenant le rapport d'une clé USB modifiée associée à `GHOST-NODE` (`10.20.40.99`).
  - **Station Kali Linux (`r2_pc` — `IT-LIN-02`) :**
    - **Suite Ghidra / IDA :** désassemblage de `/home/sysadmin/apps/nexora_ops` (vues C décompilé, ASM `check_login` et Strings) mettant en évidence la comparaison `strcmp()` sur `ops_admin` / `N0c#V4ult26`.
    - **Client NexoraOps :** une fois déverrouillé avec ces identifiants, affiche la topologie du sous-réseau `10.20.40.0/24` (`.12` Kali, `.21` serveur FTP, `.34` bastion SSH).
    - **Terminal Kali (`LinuxTerminal`) :** historique par flèches ↑/↓, inspection du binaire (`file`, `strings`, `objdump`), scan `nmap`, connexion `ftp 10.20.40.21` (`ssh_backup.txt` → `netops` / `Bastion#2026`), puis `ssh netops@10.20.40.34` révélant `auth_audit.log` et le fragment **`PR0T0C0L`** pour ouvrir la **Porte 2**.

### Salle 3 — Salle Serveur / Vault (`X ∈ [+4, +12]`)
- **Ambiance :** baies datacenter en allée froide avec grilles au sol, éclairage **éteint par défaut**, bandes lumineuses d'urgence et voyants LED dynamiques par équipement.
- **Objets interactifs :**
  - **Écran mural de topologie (`r3_diagram`) :** schéma SVG interactif zoomable (`100%` / `145%`) permettant d'accéder directement à chaque équipement de la baie.
  - **Panneau de brassage 3D (`r3_patch`) :** mode câblage 3D immersif avec 7 ports RJ45 (`PATCH_A`, `SW_IN`, `SW_OUT`, `FW_IN`, `FW_OUT`, `RTR_IN`, `RTR_BYPASS`) et 3 câbles Cat6 physiques : deux liens blancs valides et **un câble rouge saboté** branché sur `RTR_BYPASS`. Le joueur débranche l'extrémité rouge en 3D et la rebranche sur `FW_IN` : les câbles deviennent blancs, les LED passent au vert et le fragment **`C0R3`** est débloqué.
  - **Switch Cœur `SW-DIST-01` (`r3_switch`) :** activation du **SPAN Mirror** sur le port suspect `Gi0/7`, capturant le flux d'exfiltration `10.20.40.99 → 185.199.110.53:8443`.
  - **Pare-feu `FW-EDGE-01` (`r3_firewall`) :** constructeur de règle ACL à 4 champs (`Source IP`, `Destination IP`, `Port`, `Action`). Déployer `10.20.40.99 → 185.199.110.53` sur le port `8443` en `DENY` ajoute la règle `FW-409` et débloque le fragment **`N3TW0RK`** (une erreur déclenche un flash d'alerte intrusion non punitif).
  - **Routeur `RTR-CORE-01` (`r3_router`) & Serveur `SRV-VAULT-01` (`r3_server`) :** une fois le câble et le pare-feu corrigés (`NETWORK RESTORED`), la console du Vault accepte l'assemblage final **`JUSTICE-LEAGUE{BR3ACH_PR0T0C0L_C0R3_N3TW0RK}`** et illumine la **Porte de sortie (`exitDoor`)**.

---

## 4. Contrôles, Interface & Système de Score

### Commandes en Jeu
| Action | Touche / Contrôle |
| :--- | :--- |
| Se déplacer dans les salles | `W A S D` ou Flèches directionnelles |
| Orienter la caméra | Cliquer-glisser ou touche `L` (mode *Pointer Lock* FPS) |
| Inspecter un objet / actionner un interrupteur | Clic gauche ou touche `E` sur l'objet survolé |
| Fermer une fenêtre d'inspection / quitter le mode câblage 3D | `ESC` ou bouton `Close [ESC]` |
| Obtenir un indice progressif (3 niveaux par salle) | Bouton `Hint` en haut à droite |

### HUD Minimaliste & Charte Graphique (`DESIGN.md`)
- **HUD épuré :** fil d'Ariane des 3 salles + liste d'objectifs en haut à gauche, chronomètre (`Audiowide`) + bouton `Hint` en haut à droite, et légende d'objectif courante sur une ligne en bas d'écran.
- **Identité visuelle (`DESIGN.md`) :** surfaces modales blanches (`#FFFFFF`) et texte `#111827` à fort contraste, accent primaire `#3B82F6`, polices **Audiowide**, **Roboto** et **Anonymous Pro**, blocs terminaux `#111827` pour les interfaces techniques et simulations OS fidèles (Windows 11, Smartphone, Kali Linux).

### Calcul du Score Final
$$\text{Score} = \max\bigl(100,\; (\text{Salles résolues} \times 1000) + (\text{Secondes restantes} \times 2) - (\text{Indices utilisés} \times 150)\bigr)$$

---

## 5. Stack Technique & Points Forts d'Implémentation

- **3D & Post-traitement :** `three` `^0.170.0` avec `ACESFilmicToneMapping`, ombres `PCFSoftShadowMap`, pipeline `EffectComposer` (`RenderPass` + `UnrealBloomPass` + `OutputPass`), géométrie 3D procédurale et câbles courbes dynamiques (`TubeGeometry`).
- **Textures procédurales sans assets lourds :** 18 générateurs Canvas 2D dans [src/scene/textures.js](src/scene/textures.js) (parquets, béton, dalles NOC, *bump maps*, grilles de refroidissement, écrans Windows/Linux, caméras CCTV, façades de baies).
- **Animations :** `gsap` `^3.12.5` pour la focalisation caméra, les portes coulissantes, le coffre-fort, les tiroirs et les transitions de luminosité.
- **Audio procédural :** synthétiseur Web Audio API ([src/utils/sound.js](src/utils/sound.js)) générant les clics, bruits de pas, enclenchements RJ45, alertes et succès sans fichiers audio externes.
- **Sécurité côté client :** vérification des réponses et du flag final par empreintes **SHA-256 salées** (`SALT = 'aman-nuit-2026'` dans [src/utils/crypto.js](src/utils/crypto.js)) et échappement HTML systématique (`escapeHtml`) dans les interfaces simulées.

---

## 6. Installation, Développement & Déploiement

### Prérequis
- **Node.js** (v18+ recommandé) et **npm**

### Lancer en local
```bash
# 1. Installer les dépendances
npm install

# 2. Démarrer le serveur de développement Vite
npm run dev
```
Ouvrir l'URL affichée par Vite (par défaut `http://localhost:5173/`).

### Build de production & prévisualisation
```bash
# Générer le bundle statique dans dist/
npm run build

# Prévisualiser le build localement
npm run preview
```

### Déploiement sur Vercel
Le projet étant une application Vite statique sans serveur backend, il se déploie directement sur **Vercel** :
- **Framework Preset :** `Vite`
- **Build Command :** `npm run build`
- **Output Directory :** `dist`
*(Le protocole HTTPS fourni par Vercel active nativement `window.crypto.subtle` pour la vérification SHA-256.)*

---

## 7. Structure du Projet

```text
.
├── index.html                  # Point d'entrée HTML, polices Google Fonts, HUD & modales
├── package.json                # Dépendances (three, gsap, vite) et scripts npm
├── vite.config.js              # Configuration Vite (port 5173, sortie dist/)
├── DESIGN.md                   # Spécification du Design System (couleurs, typo, grille)
├── PROJECT_REPORT_SOURCE.md    # Documentation technique détaillée pour rédaction de rapport
└── src/
    ├── main.js                 # État global de la mission, timer 15:00, HUD, pont 3D ↔ UI
    ├── style.css               # Styles HUD, modales DESIGN.md, UIs Windows/Kali/Smartphone
    ├── data/
    │   └── missionData.js      # Empreintes SHA-256, flag final, indices et données des 3 salles
    ├── scene/
    │   ├── BreachScene.js      # Scène 3D des 3 salles, éclairage, physique FPS, câblage RJ45 3D
    │   ├── textures.js         # 18 générateurs de textures procédurales Canvas + bump maps
    │   └── OfficeScene.js      # Ancien prototype mono-salle (non importé par main.js)
    ├── ui/
    │   └── OverlayManager.js   # Modales d'inspection, OS simulés, Ghidra/IDA, Pare-feu & fin
    └── utils/
        ├── crypto.js           # hashAnswer (SHA-256 salé), verifyHashedAnswer, calculateScore
        ├── linuxShell.js       # Émulateur de terminal Kali (nmap, ftp, ssh, strings, objdump…)
        ├── sound.js            # Synthèse sonore Web Audio API
        └── terminalFs.js       # Ancien système de fichiers terminal (prototype non utilisé)




```


## 8. Demo link
        https://drive.google.com/file/d/1DkffBf-3SI6ELJDqQZStSPM3vIX0bpWK/view?usp=sharing
