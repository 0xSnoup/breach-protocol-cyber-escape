# Technical Reference & Project Documentation — BREACH PROTOCOL (`operation-office-breach`)

> **Purpose of this file:** Comprehensive technical reference documenting everything built in the **Breach Protocol** 3D Cyber Escape Challenge (`e:\nuit_dinfo_defit`). It is structured so an AI assistant can populate any academic or engineering report skeleton with exact, verified implementation details.

---

## 1. Project Identity & Context

- **Project Title:** Breach Protocol (`operation-office-breach`)
- **Event / Theme:** Nuit de l'Info — AMAN Technologies Cyber Escape Challenge
- **Genre:** First-Person 3D Interactive Cybersecurity Escape Room & Educational CTF Simulation (WebGL / Browser)
- **Version:** `1.0.0` (`package.json`)
- **Narrative Premise:** A rogue insider compromised the corporate network of Nexora / AMAN Technologies, tampered with physical server room cabling, planted a hidden command-and-control (C2) stream, and locked down three sequential rooms (**Room 1: Finance Suite**, **Room 2: IT / NOC Control Room**, **Room 3: Server Vault**). The player has **15:00 minutes** to investigate physical and digital clues, exploit or diagnose vulnerabilities, reverse-engineer an internal binary, remediate physical rack wiring and firewall policies, assemble the final CTF flag (`JUSTICE-LEAGUE{BR3ACH_PR0T0C0L_C0R3_N3TW0RK}`), and escape.

---

## 2. Technology Stack & Dependencies

Defined in `package.json` and `vite.config.js`:

| Layer | Technology / Package | Version / Detail | Purpose |
| :--- | :--- | :--- | :--- |
| **Build & Dev Server** | `vite` | `^5.4.11` | ES module bundling (`dist/` output, `assetsInlineLimit: 4096`) and HMR dev server (port `5173`) |
| **3D Engine** | `three` | `^0.170.0` | WebGL rendering, PBR materials, procedural geometry, raycasting, post-processing (`EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`), `GLTFLoader` |
| **Animation Engine** | `gsap` | `^3.12.5` | Smooth camera inspection focus/reset tweens, sliding drawers, hinged safe & room doors, room lighting dim/brighten transitions |
| **Frontend Runtime** | Vanilla JS (ES Modules), HTML5, CSS3 | Zero UI framework | Direct DOM state management, minimal HUD, interactive OS/terminal/device modals |
| **Cryptography** | Browser Web Crypto API (`crypto.subtle`) | SHA-256 | Salted (`aman-nuit-2026`) client-side verification of passwords, PINs, and final flag |
| **Audio Synthesis** | Web Audio API (`AudioContext`) | Zero external MP3/WAV files | Procedural UI/3D sound effects (`click`, `focus`, `success`, `error`, `alert`, `step`, `cableSnap`) |
| **Typography** | Google Fonts (`index.html`) | `Audiowide`, `Roboto`, `Anonymous Pro` | Display headings & timer, clean body copy, and monospace terminal/code blocks |

---

## 3. Repository Structure & File Inventory

### Active Application Modules
| File | Lines | Size (bytes) | Role & Responsibilities |
| :--- | :---: | :---: | :--- |
| `index.html` | 135 | 5,990 (built) | Root shell, Google Fonts import, full-screen 3D canvas container, minimal HUD, briefing modal, inspection dialog, hint/end-of-run overlay, 3D patch cabling dock |
| `src/main.js` | 370 | 13,317 | Application entry point, global mission state machine, 15:00 countdown timer, keyboard shortcuts (`L`, `ESC`), HUD updates, toast notifications, wiring `BreachScene` ↔ `OverlayManager` |
| `src/scene/BreachScene.js` | 2,176 | 91,852 | Complete 3-room 3D architectural scene, PBR lighting/post-processing, FPS controls & AABB collision, raycasting, 3D animations, and Room 3 interactive Cat6 patch cabling system |
| `src/scene/textures.js` | 636 | 21,189 | 18 procedural 2D HTML Canvas texture generators (floors, concrete walls, bump maps, monitor/phone UIs, CCTV grid, NOC telemetry, rack device faceplates, topology diagram) |
| `src/ui/OverlayManager.js` | 1,721 | 81,253 | All 2D interactive device UIs & puzzles (Money Counter, Safe, CipherNote Smartphone, Windows 11 Desktop + Edge IDOR, Kali Linux + Ghidra/IDA + NexoraOps + Terminal, CCTV, Switch/Router/Firewall/Server, Doors, Hints, Victory/Timeout screens) |
| `src/data/missionData.js` | 195 | 8,819 | Salted SHA-256 answer hashes (`ANSWER_HASHES`), `FINAL_FLAG`, progressive `ROOM_HINTS`, `caesarShift()`, and structured datasets for Rooms 1–3 (`ROOM1_DATA`, `ROOM2_DATA`, `ROOM3_DATA`) |
| `src/utils/linuxShell.js` | 301 | 10,982 | Interactive simulated Linux/Kali shell (`LinuxTerminal`) supporting local filesystem navigation, binary inspection (`file`, `strings`, `objdump`), network recon (`ip a`, `ping`, `netstat`/`ss`, `nmap`), `ftp` session, and password-gated `ssh` session |
| `src/utils/crypto.js` | 37 | 1,390 | `hashAnswer()`, `verifyHashedAnswer()`, `formatTimeMMSS()`, and `calculateScore()` |
| `src/utils/sound.js` | 78 | 1,894 | `SoundEffects` Web Audio oscillator synthesizer (`sfx` singleton) |
| `src/style.css` | 1,740 | 32,664 | Design system CSS tokens (`DESIGN.md`), minimal game HUD, modals, simulated Windows 11, Kali Linux, Smartphone, Firewall Rule Builder, 3D patch dock, intrusion flash keyframes |
| `DESIGN.md` | 71 | — | Design system specification (colors, `Roboto`/`Audiowide`/`Anonymous Pro` typography, 4/8/12/16/24/32 spacing grid, component states, anti-patterns) |
| `vite.config.js` | 12 | — | Vite build & server configuration |
| `package.json` | 19 | — | Project metadata, scripts (`dev`, `build`, `preview`), `three` & `gsap` dependencies |

### Auxiliary / Legacy Files in Workspace
- `src/scene/OfficeScene.js` (1,261 lines) & `src/utils/terminalFs.js` (192 lines): Earlier single-room prototype files retained in the workspace; not imported by `src/main.js` (superseded by `BreachScene.js` and `linuxShell.js`).
- `022.blend` (~6.86 MB) & `hall.glb` (~9.67 MB): 3D Blender source / GLB model assets present in the root directory.

---

## 4. Core Architecture & State Management (`src/main.js`)

The application uses an event-driven MVC-like separation between the **3D Spatial Controller** (`BreachScene`), the **2D Inspection & Simulation UI** (`OverlayManager`), and the **Mission Coordinator** (`src/main.js`):

1. **Global Mission State (`state`):**
   - `started`: Boolean mission active flag.
   - `roomUnlocked`: Progression tier (`1` = Finance, `2` = IT Dept, `3` = Server Room).
   - `r1PcUnlocked` / `r2PcUnlocked`: Tracks workstation authentication unlocks and syncs 3D screen textures via `breachScene.unlockPcVisual()`.
   - `exitUnlocked`: Unlocked once Room 3 cable + firewall gates pass and the final flag is validated on `SRV-VAULT-01`.
   - `secondsRemaining`: `900` seconds (15:00 countdown; turns `.urgent` red pulsing when `<= 120` seconds).
   - `hintsUsed` & `clues`: Telemetry tracked for scoring and discovery flow.
   - `auditCompleted`: Persisted in `localStorage` under `aman_breach_protocol_audit_v1 = 'secured'`.

2. **Scoring Formula (`calculateScore` in `src/utils/crypto.js`):**
   $$\text{Score} = \max\bigl(100,\; (\text{challengesSolved} \times 1000) + (\max(0, \text{secondsRemaining}) \times 2) - (\text{hintsUsed} \times 150)\bigr)$$
   With all 3 rooms cleared (`challengesSolved = 3`), maximum base + time score is `3000 + 2 * remainingSeconds`, minus `150` points per hint modal opened.

3. **Inspection Lifecycle:**
   - Clicking an object (or pressing `E` while hovered) calls `activateObjectInspection(id)`:
     - Smoothly animates the camera via GSAP to the object's pre-calibrated `camPos` / `lookAt` coordinates.
     - Opens animated 3D drawers (`r1_drawer`, `r2_cabinet`) when inspected.
     - Branches specially for `r3_patch`: activates `inPatchMode` without locking the 3D viewport so the player can click RJ45 ports directly in 3D space while viewing the floating `#patch-3d-dock`.
     - For all other objects, locks movement (`isLocked = true`) and opens the `#inspection-overlay` modal via `overlay.openObject(id, state)`.
   - Pressing `ESC` or clicking `Close [ESC]` calls `exitInspection()`, closing modals/drawers and smoothly returning the camera to the player's first-person eye position.

---

## 5. 3D Environment, Lighting & Interactive Mechanics (`src/scene/BreachScene.js` & `src/scene/textures.js`)

### 5.1 Spatial Layout & Architecture
The facility spans `24.2 m × 6.4 m` (height `3.2 m`) divided into three `8.0 m × 6.2 m` rooms along the X axis (`Z ∈ [-3.1, +3.1]`):
- **Room 1 — Finance Suite (`X ∈ [-12, -4]`):** Old parquet floor with grid bump map, seamless white concrete wall cladding, baseboards/skirting, glass security sidelights beside Door 1, executive desk, conference table with 4 chairs, wall artwork, flickering ceiling light panel, interactive desk lamp, trashcan, sliding drawer, Carnation CR7 money counter, Smartphone, Windows 11 PC, and hinged Electronic Keypad Safe.
- **Room 2 — IT / NOC & Security Control Room (`X ∈ [-4, +4]`):** Dark metallic NOC floor tiles with bump map, curved 3-wing NOC/Security command console, South Police Dispatch console, dual ceiling tube lighting fixtures, 4-panel CCTV Surveillance Wall (`CAM-01` to `CAM-04`), IT Whiteboard with sticky notes, Hardware Cabinet with sliding drawer (confiscated USB report), and Kali Linux workstation (`IT-LIN-02`).
- **Room 3 — Server Vault (`X ∈ [+4, +12]`):** Carpeted floor with raised cold-aisle grates (`createColdAisleGrateTexture`), multiple datacenter server rack banks (north/south aisle layout), Wall Network Topology Screen (`r3_diagram`), emergency lighting strips, and the primary interactive Core Rack (`r3_patch`, `r3_switch`, `r3_firewall`, `r3_router`, `r3_server`), leading to the Company Exit Door at `x = +11.9`.
- **Inter-Room Security Doors (`buildDoor`):** Located at `x = -4.0` (`door1`), `x = +4.0` (`door2`), and `x = +11.9` (`exitDoor`). Each features an illuminated overhead sign (`createDoorHeaderSignTexture`), status LED (red → green on unlock), and GSAP slide-open animation (`unlockAndOpenDoor`, `openExitDoor`).

### 5.2 Rendering, Post-Processing & Dynamic Room Lighting
- **Renderer:** `THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })`, pixel ratio capped at `2`, `PCFSoftShadowMap`, `ACESFilmicToneMapping` (`toneMappingExposure = 0.86`).
- **Post-Processing:** `EffectComposer` → `RenderPass` → `UnrealBloomPass` (strength `0.4`, radius `0.45`, threshold `0.82`) → `OutputPass` — providing subtle halos on monitor screens, LEDs, light switches, and emergency strips.
- **Per-Room Controllable Lighting (`setupRoomLighting`):**
  - Each room has 4 ceiling fixtures (2×2 grid), 2 wall sconces, 1 shadow-casting `PointLight`, 2 fill `PointLight`s, and a wall-mounted glowing **Light Switch** (`lightSwitch1`, `lightSwitch2`, `lightSwitch3`).
  - **Default Atmospheric States (`DEFAULT_ROOM_LIGHTS`):** Room 1 starts **ON** (`main: 1.85`, `fill: 0.9`, `sconce: 0.65`); Rooms 2 and 3 start **OFF** (`main: 0.22`, `fill: 0.08`, `sconce: 0.1`, glowing switch bezel `emissiveIntensity: 2.5`) so players enter dark cyber/server rooms illuminated primarily by screens, rack LEDs, and wall switches, and can toggle lights ON/OFF anytime with smooth GSAP transitions.
  - Room 1 also has an independent toggleable **Desk Lamp** (`r1_deskLamp`) and an animated subtly flickering 4th ceiling panel (`r1FlickerPanels`).

### 5.3 First-Person Navigation, Physics & Raycasting
- **Movement:** `WASD` / Arrow keys (`WALK_SPEED = 2.85 m/s`) normalized along player yaw, plus procedural footstep ticks every `0.42 s`.
- **Look Modes:** Click-and-drag camera look OR Pointer Lock FPS mode toggled via `L` (`togglePointerLock`) showing `#fps-crosshair`.
- **Collision Detection (`hitsCollider`):** Clamps player within building bounds (`X ∈ [-11.6, 11.5]`, `Z ∈ [-2.7, 2.7]`), checks locked partition doorway blockers at `x = -4` and `x = +4` (passable only through `|z| < 0.45` once `door1Open` / `door2Open` is true), and enforces `11` AABB `FURNITURE_COLLIDERS` with `0.25 m` player padding.
- **Hover & Interaction:** `THREE.Raycaster` checks interactive meshes within `7.5 m` (`4.5–5.5 m` for individual RJ45 rack ports), highlighting meshes via emissive tint (`setGroupTint`) and positioning `#hover-tooltip` at the pointer or center crosshair.

### 5.4 Procedural Canvas Textures (`src/scene/textures.js`)
18 canvas-drawn textures (plus bump maps) eliminate external image dependencies:
- Architectural & Room Props: `createCarpetTexture`, `createWoodTexture`, `createWhiteConcreteTexture`, `createOldParquetTexture`, `createNocFloorTileTexture`, `createGridBumpTexture`, `createColdAisleGrateTexture`, `createFinanceArtTexture`, `createDoorHeaderSignTexture`.
- Interactive Displays: `createWindowsScreenTexture(unlocked)`, `createLinuxScreenTexture(unlocked)`, `createSmartphoneScreenTexture()`, `createWhiteboardTexture()`, `createStickyNoteTexture()`, `createCctvGridTexture()`, `createNocTelemetryTexture()`, `createServerTopologyScreenTexture()`, `createRackPanelTexture()`.

### 5.5 Interactive 3D Rack Patch Cabling (`buildRackPatchPuzzle`)
Mounted physically on the primary Server Vault rack:
- **7 Individual Raycastable 3D RJ45 Sockets** with generous invisible sphere hitboxes (`r = 0.068`), dark/crimson housings, and live status LEDs:
  - `PATCH_A` (Patch Out), `SW_IN`, `SW_OUT`, `FW_IN`, `FW_OUT`, `RTR_IN`, and `RTR_BYPASS` (Attacker Port).
- **3 Physical 3D Patch Cords** (`TubeGeometry` curves + RJ45 plugs at both ends):
  - **Initial Compromised State (`resetPatchCables`):**
    1. `PATCH_A ↔ SW_IN` (**White**, valid)
    2. `SW_OUT ↔ RTR_BYPASS` (**Red**, glowing sabotaged bypass cable routing traffic around the Firewall!)
    3. `FW_OUT ↔ RTR_IN` (**White**, valid)
  - **Tactile Unplug / Preview / Swap / Re-plug State Machine (`handlePatchPortClick`):**
    - Clicking an occupied port unplugs that cable end and activates a bright yellow hovering preview cable (`updatePreviewCable`) tracking the cursor across ports (or clicking an empty socket snaps a dangling end directly in).
    - Clicking a port occupied by another cable cleanly swaps ends so the player never gets stuck.
    - Moving the Red cable from `RTR_BYPASS` to `FW_IN` satisfies all 3 trunk pairs (`PATCH_A↔SW_IN`, `SW_OUT↔FW_IN`, `FW_OUT↔RTR_IN`) and clears `RTR_BYPASS`, dynamically turning the 3D cable **White**, turning rack unit LEDs **Green**, playing `sfx.cableSnap()` + `sfx.success()`, and unlocking fragment **`C0R3`**.

---

## 6. Three-Room Cybersecurity Puzzle Design & Solution Path

### Room 1 — Finance Suite (Cryptography + Physical/Digital Correlation + IDOR)
- **Pedagogical Themes:** Classical cryptography (Caesar cipher), physical-to-digital credential correlation, and **OWASP A01 Broken Access Control (IDOR — Insecure Direct Object Reference)**.
- **Implemented Interactive Objects & Puzzles:**
  1. **Trashcan (`r1_trash`) & Desk Drawer (`r1_drawer`):** Reveal cipher parameters (`Caesar ROT-7`, decrypt `-7`) and ciphertext `Lzjyvd2026!` for user `e.kamel`, with one-click Copy to an internal game clipboard.
  2. **Desk Smartphone (`r1_phone` — *CipherNote Utility*):** Interactive phone modal with **ROT-N Tool** (`Decode -N` / `Encode +N`, `0–25` shift controls, Paste/Copy Output) and **Quick Notes**. Decoding `Lzjyvd2026!` by `-7` produces Windows password **`Escrow2026!`**.
  3. **Carnation CR7 Money Counter (`r1_moneyCounter`) & Electronic Safe (`r1_safe`):** CR7 receipt tape reveals `BATCH PIN #4820`. Entering `4820` on the keypad opens the 3D safe door (`setSafeOpen(true)`) and reveals the Finance Vault Backup Card pointing to `http://finance.corp.local/ledger?emp_id=104` and hinting at IT Ops Manager override `emp_id=101`.
  4. **Finance PC (`r1_pc` — *Windows 11 Pro Simulation*):**
     - Lock screen (`e.kamel`) accepts `Escrow2026!` (verified via SHA-256 hash `ANSWER_HASHES.r1_pc`).
     - Desktop environment with taskbar and apps:
       - **Notepad** (`portal_creds.txt` giving `e.kamel` / `FinAudit#94`, `audit_memo_rot5.txt` with ROT-5 encrypted hint `Check employee profile emp_id=101 on Finance Portal for IT door code.`, and editable `scratchpad.txt` with `Select All` / `Copy` / `Paste`).
       - **File Explorer** & **Recycle Bin** (hinting sequential IDs `?emp_id=101..106`).
       - **Microsoft Edge Browser** (`renderFinancePortal`): Authenticated ledger initially loads `?emp_id=104` (`e.kamel`, Finance Analyst). Editing the URL query parameter to **`emp_id=101`** exploits the **IDOR** vulnerability, exposing IT Operations Lead `m.benali`'s restricted profile and Door 1 code **`BR3ACH`**.
  5. **Door 1 (`door1`):** Entering `BR3ACH` (`ANSWER_HASHES.r1_door`) slides open the Room 1→2 partition door.

### Room 2 — IT / NOC Control Room (Reverse Engineering + Network Forensics + SSH Pivoting)
- **Pedagogical Themes:** Static binary reverse engineering (`strings`, `objdump`, decompilation of `strcmp`), internal network reconnaissance (`nmap`), FTP/SSH lateral tracing, and incident correlation.
- **Implemented Interactive Objects & Puzzles:**
  1. **IT Whiteboard (`r2_whiteboard`):** Reveals Kali workstation login `sysadmin / RootKit42?` and target subnet `10.20.40.x`.
  2. **IT Hardware Cabinet (`r2_cabinet`):** Animated sliding drawer reveals a confiscated modified USB forensics report tagging rogue host **`GHOST-NODE`** (`10.20.40.99`, MAC `DE:AD:BE:EF:09:99`) and lateral pivot path `.21 FTP -> .34 Bastion`.
  3. **CCTV Security Surveillance Wall (`r2_cctv`):** Interactive 4-camera playback selector (`CAM-01`..`CAM-04`) reconstructing the attack timeline (`22:09:44` CR7 batch → `22:12:18` intruder with red patch cord → `22:14:09` unauthorized Room 3 Vault entry → `22:15:52` rear fire exit flee).
  4. **Kali Linux Workstation (`r2_pc` — *IT-LIN-02*):**
     - Login screen validated against `ANSWER_HASHES.r2_pc` (`RootKit42?`).
     - Multi-tab Kali Desktop featuring:
       - **Ghidra / IDA Reverse Engineering Suite:** Analyzes `/home/sysadmin/apps/nexora_ops` (64-bit ELF) with switchable **Decompiler (C)**, **ASM (`check_login`)**, and **Strings** views, exposing hardcoded `strcmp()` checks against **`ops_admin`** and **`N0c#V4ult26`** (with Copy User / Copy Pass buttons).
       - **NexoraOps App:** Authenticating with `ops_admin` / `N0c#V4ult26` unlocks the internal `10.20.40.0/24` infrastructure map (`10.20.40.12` Kali Host, `10.20.40.21` FTP Drop Server, `10.20.40.34` SSH Log Bastion).
       - **Kali Terminal (`LinuxTerminal` in `src/utils/linuxShell.js`):** Interactive CLI with command history (Up/Down arrows), supporting `help`, `ls`, `cd`, `pwd`, `whoami`, `hostname`, `cat`, `grep`, `clear`, `ip a` / `ifconfig`, `ping`, `netstat` / `ss`, `file ~/apps/nexora_ops`, `strings ~/apps/nexora_ops`, `objdump -d ~/apps/nexora_ops`, `nmap`, `ftp 10.20.40.21` (`ls`, `get`/`cat ssh_backup.txt` revealing `netops` / `Bastion#2026`), and `ssh netops@10.20.40.34` (reading `auth_audit.log` to uncover rogue IP `10.20.40.99` and Room 2 fragment **`PR0T0C0L`**).
  5. **Door 2 (`door2`):** Entering `PR0T0C0L` (`ANSWER_HASHES.r2_door`) opens access into Room 3.

### Room 3 — Server Vault Finale (Physical Cabling + Switch SPAN Mirroring + Firewall ACL)
- **Pedagogical Themes:** OSI Layer 1 physical security / bypass detection, Layer 2 SPAN port mirroring / packet analysis, Layer 3/4 stateful firewall ACL authoring, and incident containment.
- **Implemented Interactive Objects & Puzzles:**
  1. **Wall Network Topology Screen (`r3_diagram`):** Zoomable (`100%` / `145%`) interactive SVG architecture schematic where clicking any device box jumps directly to that rack hardware unit.
  2. **Patch Panel & 3D Cabling (`r3_patch`):** Enters live 3D rack wiring mode (`#patch-3d-dock`) to unplug the single **Red bypass cable** from `RTR-BYPASS` and plug it into `FW-IN`. Awards fragment **`C0R3`**.
  3. **Core Switch `SW-DIST-01` (`r3_switch` — `10.20.50.2`):** Port inventory (`Gi0/1`, `Gi0/2`, `Gi0/4`, `Gi0/7` unassigned MAC `DE:AD:BE:EF:09:99`, `Gi0/10` Vault Server) with interactive **SPAN Port Mirror** toggle. Mirroring **`Gi0/7`** captures live TLSv1.3 egress telemetry (`48.2 MB`) from **`10.20.40.99` → C2 `185.199.110.53` on port `8443`**.
  4. **Edge Firewall `FW-EDGE-01` (`r3_firewall` — `10.20.50.254`):** Displays active ACL table (`FW-101`..`FW-305`) and a 4-field **ACL Rule Builder** (`Source IP`, `Destination IP`, `Port`, `Action`). Deploying **`10.20.40.99` → `185.199.110.53` port `8443` `DENY`** inserts rule `FW-409`, seals the leak, awards fragment **`N3TW0RK`**, and turns the Firewall LED green. Incorrect rules trigger a non-punishing red intrusion-alert flash (`.intrusion-flash` animation) and `sfx.alert()`.
  5. **Core Router `RTR-CORE-01` (`r3_router` — `10.20.50.1`):** Live security status panel (`NETWORK DEGRADED` → **`NETWORK RESTORED`**) and host cross-reference table (`CONTAINED / DROPPED` once both cable & firewall gates pass). Also updates Room 2's 3D threat bar color (`setRoom3Contained(true)`).
  6. **Vault Server Console `SRV-VAULT-01` (`r3_server` — `10.20.50.10`):** Locked until both Red Cable (`C0R3`) and Firewall ACL (`N3TW0RK`) pass; accepts the combined flag **`JUSTICE-LEAGUE{BR3ACH_PR0T0C0L_C0R3_N3TW0RK}`** (`ANSWER_HASHES.r3_flag`), illuminating the Exit Door.
  7. **Company Exit Door (`exitDoor`):** Clicking `[ OPEN EXIT DOOR ]` animates the exit door open and opens the Mission Complete summary (`showMissionComplete`) with elapsed time, rooms cleared (`3 / 3`), hints used, and final score.

---

## 7. UI / UX Design System & HUD Architecture

### Minimal Game HUD (`index.html` & `src/style.css`)
Designed to stay unobtrusive over the 3D viewport (no corporate header bar, no navigation menus, no clickable object strip, no intelligence search panel):
- **Top-Left (`aside.hud-left`):** 3-step room progress indicator (`1 Finance` — `2 IT Dept` — `3 Server Room`) paired with a compact 3-item objectives checklist (`.obj-item.active` / `.done`).
- **Top-Right (`aside.hud-right`):** `Audiowide` countdown timer (`#mission-timer`) and a `Hint` button (`#open-hint-btn`) opening context-aware 3-tier room hints (`ROOM_HINTS`).
- **Bottom-Center (`#current-prompt-banner`):** Single plain-text objective caption dynamically updated by `updateHud()`.
- **Contextual Hover & Crosshair:** Minimal center `#fps-crosshair` (Pointer Lock mode) and `#hover-tooltip` (`[E] / Click` target label).

### `DESIGN.md` Visual Alignment
- **Palette Tokens (`:root`):** Primary `#3B82F6`, Secondary `#8B5CF6`, Success `#16A34A`, Warning `#D97706`, Danger `#DC2626`, Card/Modal Surface `#FFFFFF`, Body Text `#111827`.
- **Contrast Separation:** Inspection modals, briefing screen, hint modal, completion screen, tables, and toast notifications use crisp `#FFFFFF` surfaces with `#111827` text and `#111827` code wells, while in-world device simulations (Windows 11 lock screen, Smartphone frame, Kali Linux desktop, SVG Topology Blueprint, 3D Patch Dock) retain their authentic device themes.
- **Interaction & Accessibility:** `4/8/12/16/24/32` spacing rhythm, `150–250ms` transitions, explicit `:hover`, `:focus-visible` (`3px` `#3B82F6` focus ring), and `:disabled` button states, plus `role="dialog" aria-modal="true"` on modal overlays.

---

## 8. Security & Verification Summary

- **Answer Protection:** All puzzle passcodes and flags (`r1_pc`, `r1_portal`, `r1_door`, `r2_pc`, `r2_ssh`, `r2_door`, `r3_flag`) are stored exclusively as salted SHA-256 hex digests (`SALT = 'aman-nuit-2026'`) in `ANSWER_HASHES` rather than plaintext checks for unlock gates, while in-game terminal/browser text is sanitized via `escapeHtml()` before DOM injection.
- **Automated Verification Observed:**
  - **Production Bundle (`vite build`):** Completed cleanly (`exit code 0`, `27 modules transformed`, built in `5.13s`, producing `dist/index.html`, CSS, and JS bundles).
  - **Node ESM Logic Verification:** Passed (`ALL_LOGIC_CHECKS_PASSED`) covering `caesarShift`, all 7 SHA-256 `ANSWER_HASHES` via `verifyHashedAnswer`, `FINAL_FLAG`, and simulated `LinuxTerminal` commands (`ip a`, `ping`, `netstat -tulnp`, `file`, `strings`, `objdump`, `nmap`, `ftp`, `ssh`).
