import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { sfx } from '../utils/sound.js';
import {
  createCarpetTexture,
  createWoodTexture,
  createWindowsScreenTexture,
  createLinuxScreenTexture,
  createWhiteboardTexture,
  createServerTopologyScreenTexture,
  createRackPanelTexture,
  createStickyNoteTexture,
  createWhiteConcreteTexture,
  createOldParquetTexture,
  createSmartphoneScreenTexture,
  createNocFloorTileTexture,
  createCctvGridTexture,
  createNocTelemetryTexture,
  createGridBumpTexture,
  createColdAisleGrateTexture,
  createFinanceArtTexture,
  createDoorHeaderSignTexture,
} from './textures.js';

const START_POS = new THREE.Vector3(-10.4, 1.62, 1.85);
const START_YAW = -0.35;
const START_PITCH = -0.08;
const WALK_SPEED = 2.85;

const DEFAULT_ROOM_LIGHTS = { 1: true, 2: false, 3: false };
const ROOM_LIGHT_PRESETS = {
  on: { main: 1.85, fill: 0.9, sconce: 0.65, panelEmissive: 1.0, sconceEmissive: 0.85, bezelEmissive: 1.1 },
  off: { main: 0.22, fill: 0.08, sconce: 0.1, panelEmissive: 0.08, sconceEmissive: 0.08, bezelEmissive: 2.5 },
};

// Furniture colliders across the 3 rooms (X: [-12..12], Z: [-3..3])
const FURNITURE_COLLIDERS = [
  // Room 1 Desk & Chair
  { minX: -9.4, maxX: -7.1, minZ: -2.4, maxZ: -0.75 },
  // Room 1 Conference Table & Four Chairs
  { minX: -8.3, maxX: -6.1, minZ: 0.65, maxZ: 2.35 },
  // Room 1 Electronic Keypad Safe
  { minX: -5.8, maxX: -4.9, minZ: -3.0, maxZ: -2.15 },
  // Room 2 Curved 3-Wing NOC / Security Command Console & Chairs
  { minX: -2.05, maxX: 1.95, minZ: -2.4, maxZ: -0.75 },
  // Room 2 South Police Dispatch Console & Operator Chair
  { minX: -1.35, maxX: 1.35, minZ: 1.25, maxZ: 2.95 },
  // Room 2 Hardware Cabinet & NOC Telemetry Rack
  { minX: -3.05, maxX: -2.15, minZ: -2.95, maxZ: -2.1 },
  { minX: 2.15, maxX: 3.1, minZ: -2.95, maxZ: -2.05 },
  // Room 3 Primary Interactive Server Rack
  { minX: 9.4, maxX: 10.7, minZ: -2.55, maxZ: -1.35 },
  // Room 3 Additional North Rack
  { minX: 4.75, maxX: 5.75, minZ: -2.65, maxZ: -1.65 },
  // Room 3 South Server Rack Bank (Left cluster & Right cluster)
  { minX: 5.0, maxX: 8.1, minZ: 1.65, maxZ: 2.65 },
  { minX: 9.0, maxX: 11.05, minZ: 1.65, maxZ: 2.65 },
];

export class BreachScene {
  constructor(container, { onHover, onSelect, onToggleRoomLight, onPointerLockChange, onPatchChange, onRoomChange }) {
    this.container = container;
    this.onHover = onHover;
    this.onSelect = onSelect;
    this.onToggleRoomLight = onToggleRoomLight;
    this.onPointerLockChange = onPointerLockChange;
    this.onPatchChange = onPatchChange;
    this.onRoomChange = onRoomChange;
    this.lastRoomNum = 1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#06090f');
    this.scene.fog = new THREE.Fog('#06090f', 9, 24);

    const w = container.clientWidth;
    const h = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.08, 45);
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    container.appendChild(this.renderer.domElement);

    // Post-processing with subtle UnrealBloomPass for clean fixture halos
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.45, 0.82);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // First-person player state
    this.playerPos = START_POS.clone();
    this.yaw = START_YAW;
    this.pitch = START_PITCH;
    this.keys = new Set();
    this.isDragging = false;
    this.pointerDownPos = { x: 0, y: 0 };
    this.lastDragPos = { x: 0, y: 0 };
    this.isPointerLocked = false;
    this.isFocusedOnObject = false;
    this.isLocked = false;
    this.movementEnabled = false;
    this.disposed = false;
    this.lastFrameTime = performance.now();

    // Room progression & lights state (Room 1 ON by default; Rooms 2 & 3 start OFF)
    this.door1Open = false;
    this.door2Open = false;
    this.exitDoorUnlocked = false;
    this.roomLights = { ...DEFAULT_ROOM_LIGHTS };
    this.roomLightRefs = {};
    this.doors = {};

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hoveredId = null;

    this.interactiveGroups = new Map();
    this.cameraTargets = new Map();
    this.blinkingLeds = [];
    this.r1DrawerMesh = null;
    this.r1ScreenMesh = null;
    this.r1DeskLampLight = null;
    this.r1DeskLampBulb = null;
    this.r1DeskLampOn = true;
    this.r1FlickerPanels = [];
    this.r1SafeDoorPivot = null;
    this.r1SafeOpen = false;
    this.r2DrawerMesh = null;
    this.r2ScreenMesh = null;
    this.r2ThreatBarMat = null;
    this.r3EmergencyStrips = [];
    this.stepTimer = 0;

    // Room 3 Tactile 3D Patch Cabling state
    this.inPatchMode = false;
    this.patchPortGroup = new THREE.Group();
    this.patchPorts = new Map();
    this.patchCables = [];
    this.heldCableIdx = null;
    this.heldFromEnd = null; // 'a' | 'b'
    this.hoveredPatchPortId = null;
    this.previewCableMesh = null;
    this.patchSolved = false;
    this.rackUnitLeds = {};

    this.applyCameraFromPlayer();
    this.buildThreeRooms();
    this.bindEvents();
    this.animate();
  }

  registerInteractive(id, label, group, camPos, lookAt) {
    group.name = id;
    group.userData.interactiveId = id;
    group.userData.label = label;
    group.traverse((child) => {
      if (child.isMesh) {
        child.userData.interactiveId = id;
        child.userData.label = label;
      }
    });
    this.interactiveGroups.set(id, group);
    this.cameraTargets.set(id, {
      position: new THREE.Vector3(...camPos),
      target: new THREE.Vector3(...lookAt),
    });
  }

  buildThreeRooms() {
    // Low global ambient base so unlit rooms stay moody while lit rooms feel comfortable
    const globalHemi = new THREE.HemisphereLight('#64748b', '#090d16', 0.14);
    this.scene.add(globalHemi);

    this.buildSharedShell();
    this.buildRoom1Finance();
    this.buildRoom2IT();
    this.buildRoom3Server();
  }

  buildSharedShell() {
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1b2433', roughness: 0.85, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#0e1522', roughness: 0.6, metalness: 0.25 });

    // Back wall (z = -3.1) & Front wall (z = +3.1) across all 3 rooms (x: -12 to +12)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(24.2, 3.2, 0.16), wallMat);
    backWall.position.set(0, 1.6, -3.1);
    backWall.receiveShadow = true;
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(24.2, 3.2, 0.16), wallMat);
    frontWall.position.set(0, 1.6, 3.1);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 6.4), wallMat);
    westWall.position.set(-12.0, 1.6, 0);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 6.4), wallMat);
    eastWall.position.set(12.0, 1.6, 0);
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(24.2, 6.4),
      new THREE.MeshStandardMaterial({ color: '#0c121e', roughness: 0.9 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.2;

    this.scene.add(backWall, frontWall, westWall, eastWall, ceiling);

    // Partition walls with doorways at x = -4 (Room 1->2) and x = +4 (Room 2->3)
    const buildPartition = (xPos) => {
      const leftSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 2.5), wallMat);
      leftSeg.position.set(xPos, 1.6, -1.85);
      const rightSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 2.5), wallMat);
      rightSeg.position.set(xPos, 1.6, 1.85);
      const headerSeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 1.2), wallMat);
      headerSeg.position.set(xPos, 2.725, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.25, 1.24), trimMat);
      frame.position.set(xPos, 1.125, 0);
      this.scene.add(leftSeg, rightSeg, headerSeg, frame);
    };
    buildPartition(-4);
    buildPartition(4);

    // Create 3 Room Floors with PBR bump/roughness texture variation
    const parquetBump = createGridBumpTexture(4, 95);
    parquetBump.repeat.set(4, 3);
    parquetBump.wrapS = THREE.RepeatWrapping;
    parquetBump.wrapT = THREE.RepeatWrapping;

    const nocBump = createGridBumpTexture(2, 110);
    nocBump.repeat.set(5, 4);
    nocBump.wrapS = THREE.RepeatWrapping;
    nocBump.wrapT = THREE.RepeatWrapping;

    const floors = [
      { x: -8, mode: 'parquet', bump: parquetBump, bumpScale: 0.014 },
      { x: 0, mode: 'noc', bump: nocBump, bumpScale: 0.016 },
      { x: 8, col: [18, 24, 34] },
    ];
    floors.forEach((f) => {
      const tex =
        f.mode === 'parquet'
          ? createOldParquetTexture()
          : f.mode === 'noc'
          ? createNocFloorTileTexture()
          : createCarpetTexture(f.col);
      tex.repeat.set(f.mode === 'parquet' ? 4 : f.mode === 'noc' ? 5 : 6, f.mode === 'parquet' ? 3 : 4);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(8.0, 6.2),
        new THREE.MeshStandardMaterial({
          map: tex,
          bumpMap: f.bump || null,
          bumpScale: f.bumpScale || 0,
          roughness: f.mode === 'parquet' ? 0.65 : f.mode === 'noc' ? 0.45 : 0.92,
          metalness: f.mode === 'noc' ? 0.24 : 0.04,
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(f.x, 0, 0);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });

    // Room 1 Seamless White Concrete Architectural Wall Cladding + Baseboard Skirting
    const concreteTex = createWhiteConcreteTexture();
    concreteTex.wrapS = THREE.RepeatWrapping;
    concreteTex.wrapT = THREE.RepeatWrapping;
    const concreteBump = createGridBumpTexture(2, 55);
    concreteBump.wrapS = THREE.RepeatWrapping;
    concreteBump.wrapT = THREE.RepeatWrapping;
    const concreteMat = (rx, ry) => {
      const cloned = concreteTex.clone();
      cloned.needsUpdate = true;
      cloned.repeat.set(rx, ry);
      const bCloned = concreteBump.clone();
      bCloned.needsUpdate = true;
      bCloned.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({
        map: cloned,
        bumpMap: bCloned,
        bumpScale: 0.008,
        roughness: 0.82,
        metalness: 0.04,
      });
    };
    const r1WallPanels = [
      { pos: [-8, 1.6, -3.01], size: [7.88, 3.16], rotY: 0, repeat: [4, 2] },
      { pos: [-8, 1.6, 3.01], size: [7.88, 3.16], rotY: Math.PI, repeat: [4, 2] },
      { pos: [-11.91, 1.6, 0], size: [6.04, 3.16], rotY: Math.PI / 2, repeat: [3, 2] },
      { pos: [-4.09, 1.6, -1.85], size: [2.44, 3.16], rotY: -Math.PI / 2, repeat: [1.5, 2] },
      { pos: [-4.09, 1.6, 1.85], size: [2.44, 3.16], rotY: -Math.PI / 2, repeat: [1.5, 2] },
      { pos: [-4.09, 2.725, 0], size: [1.18, 0.94], rotY: -Math.PI / 2, repeat: [1, 0.6] },
    ];
    r1WallPanels.forEach((p) => {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(p.size[0], p.size[1]), concreteMat(p.repeat[0], p.repeat[1]));
      panel.position.set(...p.pos);
      panel.rotation.y = p.rotY;
      panel.receiveShadow = true;
      this.scene.add(panel);
    });

    const skirtMat = new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.5, metalness: 0.2 });
    [
      { pos: [-8, 0.055, -2.99], size: [7.88, 0.11, 0.03] },
      { pos: [-8, 0.055, 2.99], size: [7.88, 0.11, 0.03] },
      { pos: [-11.89, 0.055, 0], size: [0.03, 0.11, 6.02] },
    ].forEach((sk) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(...sk.size), skirtMat);
      bar.position.set(...sk.pos);
      this.scene.add(bar);
    });

    // Illuminated Overhead Door Signage & Security Partition Glass Sidelights
    const buildHeaderSign = (x, label, col, rotY) => {
      const signTex = createDoorHeaderSignTexture(label, col);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.16, 0.22),
        new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.65, toneMapped: false })
      );
      sign.position.set(x, 2.48, 0);
      sign.rotation.y = rotY;
      this.scene.add(sign);
    };
    buildHeaderSign(-4.1, 'IT OPERATIONS · NOC CONTROL', '#38bdf8', -Math.PI / 2);
    buildHeaderSign(-3.9, 'FINANCE SUITE', '#fbbf24', Math.PI / 2);
    buildHeaderSign(3.9, 'SERVER VAULT · AUTHORIZED', '#f59e0b', -Math.PI / 2);

    const glassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.22, roughness: 0.15, metalness: 0.3 });
    [-1.08, 1.08].forEach((gz) => {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.45, 0.55), glassMat);
      pane.position.set(-4.0, 1.45, gz);
      this.scene.add(pane);
    });

    // Build 3 Room Light Fixtures + Glowing Bloom Light Switches
    this.setupRoomLighting(1, -8, -11.88, 1.3);
    this.setupRoomLighting(2, 0, -3.86, 1.2);
    this.setupRoomLighting(3, 8, 4.14, 1.2);

    // Connecting Doors (x=-4 and x=+4) and Final Exit Door (x=+11.9)
    this.buildDoor('door1', 'Door to Room 2 (IT Dept)', -4.0, 0, '#e11d48', [-5.3, 1.35, 0.1], [-4.0, 1.2, 0]);
    this.buildDoor('door2', 'Door to Room 3 (Server Room)', 4.0, 0, '#e11d48', [2.7, 1.35, 0.1], [4.0, 1.2, 0]);
    this.buildDoor('exitDoor', 'Company Exit Door', 11.9, 0, '#e11d48', [10.4, 1.35, 0.1], [11.9, 1.2, 0]);
  }

  setupRoomLighting(roomNum, centerX, switchX, switchZ) {
    const isOn = Boolean(this.roomLights[roomNum]);
    const preset = isOn ? ROOM_LIGHT_PRESETS.on : ROOM_LIGHT_PRESETS.off;

    // 4 ceiling fluorescent panels/tubes per room in a 2x2 grid
    const panelMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: roomNum === 1 ? '#fef3c7' : '#e0f2fe',
      emissiveIntensity: preset.panelEmissive,
      toneMapped: false,
    });
    const positions = [
      [centerX - 1.85, -1.2],
      [centerX + 1.85, -1.2],
      [centerX - 1.85, 1.2],
      [centerX + 1.85, 1.2],
    ];
    positions.forEach(([px, pz], idx) => {
      const panel = new THREE.Mesh(
        roomNum === 2 ? new THREE.CylinderGeometry(0.04, 0.04, 1.65, 12) : new THREE.BoxGeometry(1.55, 0.05, 0.6),
        panelMat
      );
      if (roomNum === 2) panel.rotation.z = Math.PI / 2;
      panel.position.set(px, 3.16, pz);
      this.scene.add(panel);
      if (roomNum === 1 && idx === 3) {
        this.r1FlickerPanels.push(panelMat);
      }
    });

    // 2 Wall Sconce Lights per room (back & front walls)
    const sconceMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: roomNum === 1 ? '#fde68a' : '#bae6fd',
      emissiveIntensity: preset.sconceEmissive,
      toneMapped: false,
    });
    const sconceLights = [];
    [
      [centerX - 1.6, -2.98],
      [centerX + 1.6, 2.98],
    ].forEach(([sx, sz]) => {
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.08), sconceMat);
      sconce.position.set(sx, 2.25, sz);
      this.scene.add(sconce);

      const sLight = new THREE.PointLight(roomNum === 1 ? '#fef3c7' : '#e0f2fe', preset.sconce, 10, 1.1);
      sLight.position.set(sx, 2.15, sz + (sz < 0 ? 0.35 : -0.35));
      this.scene.add(sLight);
      sconceLights.push(sLight);
    });

    // Soft-to-moderate multi-point overhead lighting array
    const mainLight = new THREE.PointLight(roomNum === 1 ? '#fff7ed' : '#f8fafc', preset.main, 14, 1.1);
    mainLight.position.set(centerX, 2.85, 0.0);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(mainLight);

    const fillLights = [
      new THREE.PointLight('#ffffff', preset.fill, 12, 1.0),
      new THREE.PointLight('#ffffff', preset.fill, 12, 1.0),
    ];
    fillLights[0].position.set(centerX - 2.1, 2.55, -1.3);
    fillLights[1].position.set(centerX + 2.1, 2.55, 1.3);
    this.scene.add(fillLights[0], fillLights[1]);

    // Emissive Light Switch Prop (glows brighter when room light is OFF)
    const swGroup = new THREE.Group();
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.24, 0.16),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 })
    );
    const glowBezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.16, 0.1),
      new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde047',
        emissiveIntensity: preset.bezelEmissive,
        toneMapped: false,
      })
    );
    glowBezel.position.x = 0.015;
    const switchHintLight = new THREE.PointLight('#fde047', 0.42, 2.2, 1.1);
    switchHintLight.position.set(0.22, 0, 0);

    swGroup.add(plate, glowBezel, switchHintLight);
    swGroup.position.set(switchX, 1.3, switchZ);
    this.scene.add(swGroup);

    this.registerInteractive(
      `lightSwitch${roomNum}`,
      `Room ${roomNum} Light Switch`,
      swGroup,
      [switchX + 1.1, 1.35, switchZ],
      [switchX, 1.3, switchZ]
    );

    this.roomLightRefs[roomNum] = { mainLight, fillLights, sconceLights, panelMat, sconceMat, glowBezel };
  }

  _applyRoomLightInstant(roomNum, on) {
    const ref = this.roomLightRefs[roomNum];
    if (!ref) return;
    const preset = on ? ROOM_LIGHT_PRESETS.on : ROOM_LIGHT_PRESETS.off;
    ref.mainLight.intensity = preset.main;
    ref.fillLights.forEach((fl) => {
      fl.intensity = preset.fill;
    });
    ref.sconceLights.forEach((sl) => {
      sl.intensity = preset.sconce;
    });
    ref.panelMat.emissiveIntensity = preset.panelEmissive;
    ref.sconceMat.emissiveIntensity = preset.sconceEmissive;
    ref.glowBezel.material.emissiveIntensity = preset.bezelEmissive;
  }

  toggleRoomLight(roomNum) {
    const ref = this.roomLightRefs[roomNum];
    if (!ref) return false;
    this.roomLights[roomNum] = !this.roomLights[roomNum];
    const on = this.roomLights[roomNum];
    const preset = on ? ROOM_LIGHT_PRESETS.on : ROOM_LIGHT_PRESETS.off;

    gsap.to(ref.mainLight, { intensity: preset.main, duration: 0.75, ease: 'power2.inOut' });
    ref.fillLights.forEach((fl) => {
      gsap.to(fl, { intensity: preset.fill, duration: 0.75, ease: 'power2.inOut' });
    });
    ref.sconceLights.forEach((sl) => {
      gsap.to(sl, { intensity: preset.sconce, duration: 0.75, ease: 'power2.inOut' });
    });
    gsap.to(ref.panelMat, { emissiveIntensity: preset.panelEmissive, duration: 0.75, ease: 'power2.inOut' });
    gsap.to(ref.sconceMat, { emissiveIntensity: preset.sconceEmissive, duration: 0.75, ease: 'power2.inOut' });
    gsap.to(ref.glowBezel.material, { emissiveIntensity: preset.bezelEmissive, duration: 0.6 });
    return on;
  }

  toggleFinanceDeskLamp() {
    this.r1DeskLampOn = !this.r1DeskLampOn;
    if (this.r1DeskLampLight) {
      gsap.to(this.r1DeskLampLight, { intensity: this.r1DeskLampOn ? 0.85 : 0, duration: 0.35 });
    }
    if (this.r1DeskLampBulb) {
      gsap.to(this.r1DeskLampBulb.material, { emissiveIntensity: this.r1DeskLampOn ? 1.8 : 0.05, duration: 0.35 });
    }
    return this.r1DeskLampOn;
  }

  buildDoor(id, label, xPos, zPos, ledHex, camPos, lookAt) {
    const group = new THREE.Group();
    const pivot = new THREE.Group();
    pivot.position.set(0, 0, -0.55);

    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.2, 1.1),
      new THREE.MeshStandardMaterial({ color: '#33261d', roughness: 0.65 })
    );
    leaf.position.set(0, 1.1, 0.55);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.75, 0.22),
      new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#0f172a', emissiveIntensity: 0.25 })
    );
    glass.position.set(0, 1.45, 0.35);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.04, 0.14),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85 })
    );
    handle.position.set(-0.02, 1.0, 0.92);
    pivot.add(leaf, glass, handle);

    const keypad = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.2, 0.12),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 })
    );
    keypad.position.set(-0.08, 1.25, 0.76);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 10, 10),
      new THREE.MeshStandardMaterial({
        color: ledHex,
        emissive: ledHex,
        emissiveIntensity: 2.2,
        toneMapped: false,
      })
    );
    led.position.set(-0.11, 1.32, 0.76);

    const glowLight = new THREE.PointLight('#10b981', 0, 4.2);
    glowLight.position.set(-0.45, 1.4, 0);

    group.add(pivot, keypad, led, glowLight);
    group.position.set(xPos, 0, zPos);
    this.scene.add(group);
    this.registerInteractive(id, label, group, camPos, lookAt);

    this.doors[id] = { pivot, led, glowLight };
  }

  unlockAndOpenDoor(doorId) {
    const d = this.doors[doorId];
    if (!d) return;
    d.led.material.color.setHex(0x10b981);
    d.led.material.emissive.setHex(0x10b981);
    d.led.material.emissiveIntensity = 3.0;
    gsap.to(d.glowLight, { intensity: 1.8, duration: 0.6 });
    gsap.to(d.pivot.rotation, { y: -1.45, duration: 1.0, ease: 'power2.inOut' });
    if (doorId === 'door1') this.door1Open = true;
    if (doorId === 'door2') this.door2Open = true;
  }

  lightUpExitDoor() {
    this.exitDoorUnlocked = true;
    const d = this.doors.exitDoor;
    if (!d) return;
    d.led.material.color.setHex(0x10b981);
    d.led.material.emissive.setHex(0x10b981);
    d.led.material.emissiveIntensity = 3.4;
    gsap.to(d.glowLight, { intensity: 2.4, duration: 0.9 });
  }

  openExitDoor(onComplete) {
    const d = this.doors.exitDoor;
    if (!d) {
      onComplete?.();
      return;
    }
    gsap.to(d.pivot.rotation, {
      y: -1.45,
      duration: 1.0,
      ease: 'power2.inOut',
      onComplete: () => onComplete?.(),
    });
  }

  buildRoom1Finance() {
    const woodMat = new THREE.MeshStandardMaterial({ map: createWoodTexture(), roughness: 0.52 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.72 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.25 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#d4d8df', roughness: 0.22, metalness: 0.9 });

    // Executive Finance Desk with Pedestal Cabinet & Modesty Panel at (-8.3, 0, -1.7)
    const desk = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.0), woodMat);
    top.position.y = 0.76;
    top.castShadow = true;
    top.receiveShadow = true;
    const modesty = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.04), woodMat);
    modesty.position.set(0, 0.5, -0.44);
    const deskMat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.008, 0.42), darkMat);
    deskMat.position.set(-0.05, 0.794, 0.06);
    desk.add(top, modesty, deskMat);

    // Side pedestal cabinet + steel legs
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.85), woodMat);
    ped.position.set(0.76, 0.36, 0);
    ped.castShadow = true;
    desk.add(ped);
    [[-1.0, -0.42], [-1.0, 0.42]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.06), steelMat);
      leg.position.set(lx, 0.37, lz);
      desk.add(leg);
    });
    desk.position.set(-8.3, 0, -1.7);
    this.scene.add(desk);

    // Ergonomic Executive Office Chair (5-star caster base, armrests, curved backrest, headrest)
    const chair = new THREE.Group();
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.65, metalness: 0.1 });
    const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.04, 5), steelMat);
    baseHub.position.y = 0.06;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.38, 12), steelMat);
    cyl.position.y = 0.25;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), leatherMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.58, 0.07), leatherMat);
    backrest.position.set(0, 0.78, 0.24);
    backrest.rotation.x = -0.08;
    backrest.castShadow = true;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), leatherMat);
    headrest.position.set(0, 1.13, 0.26);
    [-0.28, 0.28].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.32), darkMat);
      arm.position.set(ax, 0.64, 0.02);
      chair.add(arm);
    });
    chair.add(baseHub, cyl, seat, backrest, headrest);
    chair.position.set(-8.32, 0, -0.9);
    chair.rotation.y = 0.22;
    this.scene.add(chair);

    // Keyboard, Mouse & Desktop Tower beside monitor
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.02, 0.15), darkMat);
    keyboard.position.set(-8.32, 0.805, -1.56);
    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.028, 0.11), darkMat);
    mouse.position.set(-7.98, 0.81, -1.56);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.44, 0.44), steelMat);
    tower.position.set(-8.82, 1.01, -1.82);
    tower.castShadow = true;
    const towerLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.12, 0.01),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 2.0 })
    );
    towerLed.position.set(-8.82, 1.08, -1.595);
    this.scene.add(keyboard, mouse, tower, towerLed);

    // Optional CGTrader / Custom GLB Override Hook (/public/models/finance_desk.glb)
    this._tryLoadOptionalGlb('/models/finance_desk.glb', [-8.3, 0, -1.7]);

    // Sliding Desk Drawer (with ciphertext)
    const drawerGrp = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.52), steelMat);
    housing.position.y = 0.61;
    this.r1DrawerMesh = new THREE.Group();
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.17, 0.04), woodMat);
    front.position.set(0, 0.61, 0.27);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.03), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85 }));
    pull.position.set(0, 0.61, 0.3);
    this.r1DrawerMesh.add(front, pull);
    drawerGrp.add(housing, this.r1DrawerMesh);
    drawerGrp.position.set(-7.54, 0, -1.7);
    this.scene.add(drawerGrp);
    this.registerInteractive('r1_drawer', 'Finance Desk Drawer', drawerGrp, [-7.54, 0.9, -0.82], [-7.54, 0.61, -1.5]);

    // Trashcan (with Caesar ROT-N hint)
    const trash = new THREE.Group();
    const binMat = new THREE.MeshStandardMaterial({ color: '#27303f', metalness: 0.55, roughness: 0.5 });
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 18, 1, true), binMat);
    bin.material.side = THREE.DoubleSide;
    bin.position.y = 0.21;
    const noteBall = new THREE.Mesh(new THREE.DodecahedronGeometry(0.06, 0), new THREE.MeshStandardMaterial({ color: '#fef08a' }));
    noteBall.position.set(0, 0.16, 0);
    trash.add(bin, noteBall);
    trash.position.set(-6.9, 0, -1.55);
    this.scene.add(trash);
    this.registerInteractive('r1_trash', 'Office Trashcan', trash, [-6.85, 0.92, -0.85], [-6.9, 0.22, -1.55]);

    // Game-Ready Smartphone on Finance Desk beside Mouse (with optional GLB override)
    const phoneGrp = new THREE.Group();
    const phoneChassisMat = new THREE.MeshStandardMaterial({ color: '#1c2430', roughness: 0.28, metalness: 0.85 });
    const phoneRim = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.011, 0.172), phoneChassisMat);
    phoneRim.position.y = 0.0055;
    phoneRim.castShadow = true;
    const phoneGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.003, 0.166),
      new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.15, metalness: 0.4 })
    );
    phoneGlass.position.y = 0.0115;
    const phoneTex = createSmartphoneScreenTexture();
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.074, 0.154),
      new THREE.MeshStandardMaterial({ map: phoneTex, emissive: '#ffffff', emissiveMap: phoneTex, emissiveIntensity: 0.72, toneMapped: false })
    );
    phoneScreen.rotation.x = -Math.PI / 2;
    phoneScreen.position.y = 0.0135;
    const sideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.024), chromeMat);
    sideBtn.position.set(0.044, 0.006, -0.015);
    const phoneCamBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.003, 0.014), darkMat);
    phoneCamBar.position.set(-0.018, 0.0, -0.062);
    phoneGrp.add(phoneRim, phoneGlass, phoneScreen, sideBtn, phoneCamBar);
    phoneGrp.position.set(-7.62, 0.795, -1.5);
    phoneGrp.rotation.y = 0.28;
    this.scene.add(phoneGrp);
    this.registerInteractive('r1_phone', 'Smartphone (ROT-N Cipher Tool)', phoneGrp, [-7.62, 1.12, -1.08], [-7.62, 0.8, -1.5]);
    this._tryLoadOptionalGlb('/models/smartphone.glb', [-7.62, 0.795, -1.5], 0.28);

    // Windows Desktop PC
    const pcGrp = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.38, 0.03), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
    bezel.position.set(0, 0.3, 0);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), steelMat);
    stand.position.set(0, 0.11, -0.02);
    const winTex = createWindowsScreenTexture(false);
    this.r1ScreenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.6, 0.34),
      new THREE.MeshStandardMaterial({ map: winTex, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 0.48 })
    );
    this.r1ScreenMesh.position.set(0, 0.3, 0.017);
    pcGrp.add(stand, bezel, this.r1ScreenMesh);
    pcGrp.position.set(-8.3, 0.79, -1.85);
    this.scene.add(pcGrp);
    this.registerInteractive('r1_pc', 'Windows Finance PC (e.kamel)', pcGrp, [-8.3, 1.15, -1.05], [-8.3, 1.08, -1.85]);

    // Room 1 Toggleable Desk Lamp (warm light, ON initially)
    const lampGrp = new THREE.Group();
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.025, 16), steelMat);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 10), steelMat);
    lampStem.position.y = 0.18;
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.12, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, side: THREE.DoubleSide })
    );
    lampShade.position.set(0.06, 0.36, 0.04);
    lampShade.rotation.z = -0.35;
    this.r1DeskLampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 12, 12),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fbbf24',
        emissiveIntensity: 2.4,
        toneMapped: false,
      })
    );
    this.r1DeskLampBulb.position.set(0.06, 0.33, 0.04);
    this.r1DeskLampLight = new THREE.PointLight('#fbbf24', 0.85, 3.6, 1.2);
    this.r1DeskLampLight.position.set(0.08, 0.32, 0.06);
    lampGrp.add(lampBase, lampStem, lampShade, this.r1DeskLampBulb, this.r1DeskLampLight);
    lampGrp.position.set(-9.05, 0.8, -1.75);
    this.scene.add(lampGrp);
    this.registerInteractive('r1_deskLamp', 'Finance Desk Lamp (Toggle ON/OFF)', lampGrp, [-8.6, 1.15, -1.05], [-9.05, 1.0, -1.75]);

    // Small warm accent glow near Drawer & Trashcan so interactables stand out
    const drawerTrashGlow = new THREE.PointLight('#fde68a', 0.4, 2.8, 1.2);
    drawerTrashGlow.position.set(-7.2, 0.88, -1.35);
    this.scene.add(drawerTrashGlow);

    // 1. Conference Table with Four Black Office Chairs at (-7.2, 0, 1.45)
    const blackLeatherMat = new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.58, metalness: 0.14 });
    const confGrp = new THREE.Group();
    const confTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.055, 0.98),
      new THREE.MeshStandardMaterial({ color: '#272b33', roughness: 0.42, metalness: 0.18 })
    );
    confTop.position.y = 0.75;
    confTop.castShadow = true;
    confTop.receiveShadow = true;
    const confTrim = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.025, 1.02), darkMat);
    confTrim.position.y = 0.725;
    confGrp.add(confTop, confTrim);
    [-0.65, 0.65].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.71, 14), chromeMat);
      col.position.set(px, 0.36, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.74), chromeMat);
      foot.position.set(px, 0.015, 0);
      confGrp.add(col, foot);
    });
    confGrp.position.set(-7.2, 0, 1.45);
    this.scene.add(confGrp);

    const buildBlackChair = (cx, cz, rotY) => {
      const cGrp = new THREE.Group();
      const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.035, 5), chromeMat);
      cBase.position.y = 0.05;
      const cCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 10), chromeMat);
      cCyl.position.y = 0.24;
      const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.44), blackLeatherMat);
      cSeat.position.y = 0.43;
      cSeat.castShadow = true;
      const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.055), blackLeatherMat);
      cBack.position.set(0, 0.69, -0.2);
      cBack.rotation.x = 0.08;
      cBack.castShadow = true;
      [-0.24, 0.24].forEach((ax) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.26), blackLeatherMat);
        arm.position.set(ax, 0.58, 0.01);
        cGrp.add(arm);
      });
      cGrp.add(cBase, cCyl, cSeat, cBack);
      cGrp.position.set(cx, 0, cz);
      cGrp.rotation.y = rotY;
      this.scene.add(cGrp);
    };
    [
      [-7.65, 0.88, 0.08],
      [-6.75, 0.88, -0.08],
      [-7.65, 2.02, Math.PI - 0.08],
      [-6.75, 2.02, Math.PI + 0.08],
    ].forEach(([cx, cz, ry]) => buildBlackChair(cx, cz, ry));
    this._tryLoadOptionalGlb('/models/conference_table.glb', [-7.2, 0, 1.45]);

    // 2. Carnation CR7 Mixed-Denomination Money Counter on Conference Table
    const mcGrp = new THREE.Group();
    const mcBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.19, 0.26),
      new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.42, metalness: 0.22 })
    );
    mcBody.position.y = 0.095;
    mcBody.castShadow = true;
    const mcSide = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.14, 0.19), steelMat);
    mcSide.position.set(0, 0.09, -0.02);
    const mcHopperL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.12, 0.13), steelMat);
    mcHopperL.position.set(-0.11, 0.21, -0.05);
    const mcHopperR = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.12, 0.13), steelMat);
    mcHopperR.position.set(0.11, 0.21, -0.05);
    const billsMat = new THREE.MeshStandardMaterial({ color: '#4d7c5d', roughness: 0.8 });
    const topBills = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.085), billsMat);
    topBills.position.set(0, 0.2, -0.04);
    topBills.rotation.x = 0.25;
    const stackBills = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.085), billsMat);
    stackBills.position.set(0, 0.035, 0.125);
    stackBills.rotation.x = -0.18;
    const mcDisplay = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.045),
      new THREE.MeshStandardMaterial({ color: '#052e16', emissive: '#22c55e', emissiveIntensity: 1.65, toneMapped: false })
    );
    mcDisplay.position.set(-0.04, 0.17, 0.128);
    mcDisplay.rotation.x = -0.45;
    const mcKeypad = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.045, 0.01),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 })
    );
    mcKeypad.position.set(0.07, 0.165, 0.128);
    mcKeypad.rotation.x = -0.45;
    mcGrp.add(mcBody, mcSide, mcHopperL, mcHopperR, topBills, stackBills, mcDisplay, mcKeypad);
    mcGrp.position.set(-6.8, 0.778, 1.45);
    mcGrp.rotation.y = -0.55;
    this.scene.add(mcGrp);
    this.registerInteractive('r1_moneyCounter', 'Carnation CR7 Money Counter', mcGrp, [-7.55, 1.25, 1.85], [-6.8, 0.9, 1.45]);
    this._tryLoadOptionalGlb('/models/money_counter.glb', [-6.8, 0.778, 1.45], -0.55);

    // 3. Heavy Steel Safe with Hinged Electronic Keypad Door at (-5.35, 0, -2.55)
    const safeGrp = new THREE.Group();
    const safeSteel = new THREE.MeshStandardMaterial({ color: '#242b36', roughness: 0.48, metalness: 0.68 });
    const safeBack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.52), safeSteel);
    safeBack.position.set(0, 0.44, -0.02);
    safeBack.castShadow = true;
    safeBack.receiveShadow = true;
    const safeAuditCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.015, 0.18),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.35 })
    );
    safeAuditCard.position.set(0, 0.38, 0.05);

    this.r1SafeDoorPivot = new THREE.Group();
    this.r1SafeDoorPivot.position.set(-0.29, 0.44, 0.285);
    const safeDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.78, 0.045),
      new THREE.MeshStandardMaterial({ color: '#323b49', roughness: 0.4, metalness: 0.74 })
    );
    safeDoor.position.set(0.29, 0, 0);
    const keypadBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.03), darkMat);
    keypadBox.position.set(0.42, 0.1, 0.03);
    const keypadScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 0.038),
      new THREE.MeshStandardMaterial({ color: '#052e16', emissive: '#10b981', emissiveIntensity: 1.5, toneMapped: false })
    );
    keypadScreen.position.set(0.42, 0.16, 0.047);
    const safeHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), chromeMat);
    safeHub.rotation.x = Math.PI / 2;
    safeHub.position.set(0.21, 0.02, 0.035);
    this.r1SafeDoorPivot.add(safeDoor, keypadBox, keypadScreen, safeHub);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.018, 0.018), chromeMat);
      spoke.position.set(0.21, 0.02, 0.057);
      spoke.rotation.z = (s * Math.PI) / 3;
      this.r1SafeDoorPivot.add(spoke);
    }
    safeGrp.add(safeBack, safeAuditCard, this.r1SafeDoorPivot);
    safeGrp.position.set(-5.35, 0, -2.55);
    this.scene.add(safeGrp);
    this.registerInteractive('r1_safe', 'Electronic Keypad Safe', safeGrp, [-5.35, 1.05, -1.35], [-5.35, 0.52, -2.55]);
    this._tryLoadOptionalGlb('/models/finance_safe.glb', [-5.35, 0, -2.55]);

    // 4. Room 1 Atmospheric Decorations (Plant, Framed Chart, Audit Binder, Mug, Pen Cup & Clock)
    const plantGrp = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 16), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 }));
    pot.position.y = 0.19;
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
    for (let l = 0; l < 7; l++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.48, 6), leafMat);
      const ang = (l / 7) * Math.PI * 2;
      leaf.position.set(Math.cos(ang) * 0.1, 0.55 + (l % 2) * 0.06, Math.sin(ang) * 0.1);
      leaf.rotation.z = -Math.cos(ang) * 0.55;
      leaf.rotation.x = Math.sin(ang) * 0.55;
      plantGrp.add(leaf);
    }
    plantGrp.add(pot);
    plantGrp.position.set(-11.45, 0, -2.55);
    this.scene.add(plantGrp);

    const artGrp = new THREE.Group();
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.96, 0.04), darkMat);
    const artPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.86),
      new THREE.MeshStandardMaterial({ map: createFinanceArtTexture(), roughness: 0.45 })
    );
    artPlane.position.z = 0.022;
    artGrp.add(artFrame, artPlane);
    artGrp.position.set(-7.2, 1.82, 2.98);
    artGrp.rotation.y = Math.PI;
    this.scene.add(artGrp);

    const ledgerBinder = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.32), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55 }));
    ledgerBinder.position.set(-7.62, 0.798, 1.48);
    ledgerBinder.rotation.y = 0.22;
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.09, 14), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }));
    mug.position.set(-7.32, 0.822, 1.25);
    const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.1, 12), steelMat);
    penCup.position.set(-7.35, 0.84, -1.94);
    const deskClock = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.065, 0.045),
      new THREE.MeshStandardMaterial({ color: '#020617', emissive: '#38bdf8', emissiveIntensity: 0.85 })
    );
    deskClock.position.set(-8.62, 0.825, -1.92);
    this.scene.add(ledgerBinder, mug, penCup, deskClock);
  }

  setSafeOpen(open) {
    this.r1SafeOpen = open;
    if (!this.r1SafeDoorPivot) return;
    gsap.to(this.r1SafeDoorPivot.rotation, { y: open ? -1.45 : 0, duration: 0.65, ease: 'power2.out' });
  }

  _tryLoadOptionalGlb(url, pos, rotY = 0) {
    fetch(url, { method: 'HEAD' })
      .then((r) => {
        if (r.ok && !(r.headers.get('content-type') || '').includes('text/html')) {
          new GLTFLoader().load(url, (gltf) => {
            gltf.scene.position.set(...pos);
            gltf.scene.rotation.y = rotY;
            this.scene.add(gltf.scene);
          });
        }
      })
      .catch(() => {});
  }

  buildRoom2IT() {
    // Hybrid Police Security Control Room + Realistic NOC Operations Centre
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1b2434', roughness: 0.38, metalness: 0.72 });
    const consoleTopMat = new THREE.MeshStandardMaterial({ color: '#273244', roughness: 0.45, metalness: 0.28 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#090f1a', roughness: 0.48, metalness: 0.35 });
    const cyanLedMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 1.85,
      toneMapped: false,
    });
    const amberBeaconMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 1.9,
      toneMapped: false,
    });

    const cctvTex = createCctvGridTexture();
    const nocTex = createNocTelemetryTexture();

    const makeScreenUnit = (w, h, tex, emissiveStrength = 0.65) => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.045, h + 0.045, 0.03), darkMat);
      frame.castShadow = true;
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
          map: tex,
          emissive: '#ffffff',
          emissiveMap: tex,
          emissiveIntensity: emissiveStrength,
        })
      );
      panel.position.z = 0.017;
      grp.add(frame, panel);
      return grp;
    };

    const makeOperatorChair = (cx, cz, rotY) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.04, 5), steelMat);
      base.position.y = 0.05;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 12), steelMat);
      stem.position.y = 0.24;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.48), darkMat);
      seat.position.y = 0.44;
      seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.06), darkMat);
      back.position.set(0, 0.74, 0.21);
      back.rotation.x = -0.07;
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.05), steelMat);
      crest.position.set(0, 1.06, 0.23);
      grp.add(base, stem, seat, back, crest);
      grp.position.set(cx, 0, cz);
      grp.rotation.y = rotY;
      this.scene.add(grp);
    };

    // 1. Curved 3-Wing Ergonomic NOC + Police Control Console Desk (center + left/right wings)
    const buildConsoleSegment = (x, z, w, rotY = 0) => {
      const seg = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.84), consoleTopMat);
      top.position.y = 0.76;
      top.castShadow = true;
      top.receiveShadow = true;
      const riser = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.07, 0.26), darkMat);
      riser.position.set(0, 0.82, -0.25);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.022, 0.022), cyanLedMat);
      trim.position.set(0, 0.72, 0.42);
      const modesty = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.46, 0.05), steelMat);
      modesty.position.set(0, 0.48, -0.35);
      [-w * 0.42, w * 0.42].forEach((px) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.73, 0.62), steelMat);
        leg.position.set(px, 0.365, 0);
        seg.add(leg);
      });
      seg.add(top, riser, trim, modesty);
      seg.position.set(x, 0, z);
      seg.rotation.y = rotY;
      this.scene.add(seg);
    };
    buildConsoleSegment(-0.05, -1.78, 1.85, 0);
    buildConsoleSegment(-1.38, -1.48, 1.08, 0.48);
    buildConsoleSegment(1.28, -1.48, 1.08, -0.48);

    // Tactical Keyboard, Comms Keypad & Security Headset on Primary Desk
    const r2Kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), darkMat);
    r2Kb.position.set(-0.05, 0.805, -1.55);
    const commsPad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.16), steelMat);
    commsPad.position.set(-0.56, 0.81, -1.55);
    const radioLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.01), amberBeaconMat);
    radioLed.position.set(-0.56, 0.835, -1.47);
    this.scene.add(r2Kb, commsPad, radioLed);

    // Dual Tactical Operator Chairs at Main Control Console
    makeOperatorChair(-0.08, -0.96, 0.06);
    makeOperatorChair(1.05, -0.94, -0.42);

    // Primary Interactive Linux PC (IT-LIN-02) mounted at center NOC bay
    const linuxGrp = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.03), darkMat);
    bezel.position.set(0, 0.31, 0);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), steelMat);
    stand.position.set(0, 0.07, -0.02);
    const linTex = createLinuxScreenTexture(false);
    this.r2ScreenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.38),
      new THREE.MeshStandardMaterial({ map: linTex, emissive: '#ffffff', emissiveMap: linTex, emissiveIntensity: 0.55 })
    );
    this.r2ScreenMesh.position.set(0, 0.31, 0.017);
    linuxGrp.add(stand, bezel, this.r2ScreenMesh);
    linuxGrp.position.set(-0.08, 0.855, -2.0);
    this.scene.add(linuxGrp);
    this.registerInteractive('r2_pc', 'Linux IT Workstation (IT-LIN-02)', linuxGrp, [-0.08, 1.18, -1.12], [-0.08, 1.14, -2.0]);

    // Flanking Desk Surveillance & Telemetry Monitors (Left CCTV + Right NOC Graph)
    const leftCctvMon = makeScreenUnit(0.62, 0.36, cctvTex, 0.72);
    leftCctvMon.position.set(-0.98, 1.08, -1.78);
    leftCctvMon.rotation.y = 0.42;
    const rightNocMon = makeScreenUnit(0.62, 0.36, nocTex, 0.72);
    rightNocMon.position.set(0.88, 1.08, -1.78);
    rightNocMon.rotation.y = -0.42;
    const wingCctv = makeScreenUnit(0.54, 0.32, cctvTex, 0.65);
    wingCctv.position.set(-1.42, 1.06, -1.48);
    wingCctv.rotation.y = 0.56;
    const wingNoc = makeScreenUnit(0.54, 0.32, nocTex, 0.65);
    wingNoc.position.set(1.32, 1.06, -1.48);
    wingNoc.rotation.y = -0.56;
    this.scene.add(leftCctvMon, rightNocMon, wingCctv, wingNoc);

    // 2. North Video Surveillance & NOC Wall (flanking central IT Whiteboard)
    const wallBar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.06, 0.08), steelMat);
    wallBar.position.set(0.0, 2.38, -2.96);
    this.scene.add(wallBar);

    const wallCctvLeft = makeScreenUnit(1.52, 0.92, cctvTex, 0.7);
    wallCctvLeft.position.set(-1.62, 1.76, -2.97);
    const wallNocRight = makeScreenUnit(1.52, 0.92, nocTex, 0.7);
    wallNocRight.position.set(1.62, 1.76, -2.97);
    this.scene.add(wallCctvLeft, wallNocRight);
    this.registerInteractive('r2_cctv', 'CCTV Security Surveillance Wall', wallCctvLeft, [-1.62, 1.72, -1.2], [-1.62, 1.76, -2.97]);

    // Overhead Cable Tray + SOC Threat Level Status Light Bar
    const r2CableTray = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.05, 0.3), steelMat);
    r2CableTray.position.set(0.3, 2.58, -2.52);
    this.r2ThreatBarMat = new THREE.MeshStandardMaterial({
      color: '#fecdd3',
      emissive: '#ef4444',
      emissiveIntensity: 1.9,
      toneMapped: false,
    });
    const threatBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.045, 0.05), this.r2ThreatBarMat);
    threatBar.position.set(0.0, 2.52, -2.92);
    this.scene.add(r2CableTray, threatBar);

    // Police Control Room Status Alert Beacons along top Video Wall Bar
    ['#38bdf8', '#f59e0b', '#10b981', '#e11d48'].forEach((col, i) => {
      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.04, 0.04),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.1, toneMapped: false })
      );
      beacon.position.set(-1.8 + i * 1.2, 2.44, -2.93);
      this.scene.add(beacon);
      this.blinkingLeds.push({ mesh: beacon, speed: 1.8 + i * 0.7, phase: i });
    });

    // Desk Lamp illuminating Whiteboard & Control Desk
    const r2Lamp = new THREE.Group();
    const r2Base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.025, 14), steelMat);
    const r2Stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 10), steelMat);
    r2Stem.position.y = 0.17;
    const r2Bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#e0f2fe', emissiveIntensity: 2.2, toneMapped: false })
    );
    r2Bulb.position.set(-0.04, 0.34, -0.05);
    r2Lamp.add(r2Base, r2Stem, r2Bulb);
    r2Lamp.position.set(0.7, 0.8, -1.96);
    this.scene.add(r2Lamp);

    const pcGlow = new THREE.PointLight('#38bdf8', 0.58, 3.6, 1.2);
    pcGlow.position.set(-0.08, 1.25, -1.4);
    this.scene.add(pcGlow);

    const wbSpot = new THREE.SpotLight('#e0f2fe', 0.9, 4.8, Math.PI * 0.36, 0.5);
    wbSpot.position.set(0.55, 1.4, -1.7);
    wbSpot.target.position.set(0.0, 1.75, -3.0);
    this.scene.add(wbSpot, wbSpot.target);

    // 3. South Police Security Dispatch Station (facing North aisle at z = +2.25)
    buildConsoleSegment(0.0, 2.25, 2.35, Math.PI);
    const dispatchCctv = makeScreenUnit(0.68, 0.4, cctvTex, 0.68);
    dispatchCctv.position.set(-0.42, 1.06, 2.36);
    dispatchCctv.rotation.y = Math.PI - 0.16;
    const dispatchNoc = makeScreenUnit(0.68, 0.4, nocTex, 0.68);
    dispatchNoc.position.set(0.42, 1.06, 2.36);
    dispatchNoc.rotation.y = Math.PI + 0.16;
    const dispatchRadio = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.2), darkMat);
    dispatchRadio.position.set(0.9, 0.84, 2.15);
    [-0.25, 0.25].forEach((mx) => {
      const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.24, 8), steelMat);
      micStem.position.set(mx, 0.9, 2.02);
      micStem.rotation.x = 0.28;
      this.scene.add(micStem);
    });
    const coiledCord = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.012, 8, 20),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 })
    );
    coiledCord.rotation.x = Math.PI / 2;
    coiledCord.position.set(-1.45, 0.805, -1.35);
    makeOperatorChair(0.0, 1.56, Math.PI);
    this.scene.add(dispatchCctv, dispatchNoc, dispatchRadio, coiledCord);

    // 4. NOC Corner Telemetry Rack & Blinking LEDs (right corner)
    const miniRack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.68, 0.54), steelMat);
    miniRack.position.set(2.6, 0.84, -2.52);
    this.scene.add(miniRack);
    const ledColors = ['#10b981', '#38bdf8', '#f59e0b', '#ef4444', '#10b981', '#38bdf8'];
    ledColors.forEach((col, i) => {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 8, 8),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.4, toneMapped: false })
      );
      led.position.set(2.4 + i * 0.075, 1.42, -2.24);
      this.scene.add(led);
      this.blinkingLeds.push({ mesh: led, speed: 2.8 + i * 0.9, phase: i * 0.7 });
    });
    const itRackGlow = new THREE.PointLight('#38bdf8', 0.65, 3.6, 1.2);
    itRackGlow.position.set(2.55, 1.35, -2.0);
    this.scene.add(itRackGlow);

    // Whiteboard & Sticky Note (Center of North Video Wall)
    const wbGrp = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.95, 0.04), steelMat);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.87),
      new THREE.MeshStandardMaterial({ map: createWhiteboardTexture(), roughness: 0.45 })
    );
    board.position.z = 0.022;
    const sticky = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshStandardMaterial({ map: createStickyNoteTexture('SUBNET', '10.20.40.0/24') })
    );
    sticky.position.set(0.5, -0.24, 0.025);
    wbGrp.add(frame, board, sticky);
    wbGrp.position.set(0.0, 1.75, -2.99);
    this.scene.add(wbGrp);
    this.registerInteractive('r2_whiteboard', 'IT Whiteboard & Sticky Notes', wbGrp, [0.0, 1.7, -1.6], [0.0, 1.75, -2.99]);

    // IT Hardware Cabinet (Left North Corner)
    const cabGrp = new THREE.Group();
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.15, 0.58), steelMat);
    cabBody.position.y = 0.575;
    this.r2DrawerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.04), new THREE.MeshStandardMaterial({ color: '#475569' }));
    this.r2DrawerMesh.position.set(0, 0.86, 0.29);
    cabGrp.add(cabBody, this.r2DrawerMesh);
    cabGrp.position.set(-2.6, 0, -2.52);
    this.scene.add(cabGrp);
    this.registerInteractive('r2_cabinet', 'IT Hardware Cabinet', cabGrp, [-2.6, 1.1, -1.42], [-2.6, 0.8, -2.52]);

    // Optional CGTrader GLB Override Hooks for NOC / Police Security Control Room
    this._tryLoadOptionalGlb('/models/noc_control_room.glb', [0, 0, 0]);
    this._tryLoadOptionalGlb('/models/police_security_room.glb', [0, 0, 0]);
  }

  buildRoom3Server() {
    const rackMetal = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.75, roughness: 0.35 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8 });

    // Large Wall-Mounted Network Topology Screen
    const wallScreenGrp = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 0.05), rackMetal);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.46, 1.22),
      new THREE.MeshStandardMaterial({
        map: createServerTopologyScreenTexture(),
        emissive: '#ffffff',
        emissiveMap: createServerTopologyScreenTexture(),
        emissiveIntensity: 0.6,
      })
    );
    screen.position.z = 0.028;
    wallScreenGrp.add(bezel, screen);
    wallScreenGrp.position.set(7.35, 1.72, -3.0);
    this.scene.add(wallScreenGrp);
    this.registerInteractive('r3_diagram', 'Wall Network Topology Screen', wallScreenGrp, [7.35, 1.7, -1.2], [7.35, 1.72, -3.0]);

    // Dedicated Accent Spotlight on Wall Network Topology Screen so diagram is always legible
    const screenSpot = new THREE.SpotLight('#bae6fd', 1.9, 6.0, Math.PI * 0.36, 0.5);
    screenSpot.position.set(7.35, 2.75, -1.35);
    screenSpot.target.position.set(7.35, 1.72, -3.0);
    this.scene.add(screenSpot, screenSpot.target);

    // Cold-Aisle Perforated Grates & Under-Floor Cyan Glow down Center Walkway
    const grateTex = createColdAisleGrateTexture();
    grateTex.repeat.set(6, 1.2);
    grateTex.wrapS = THREE.RepeatWrapping;
    grateTex.wrapT = THREE.RepeatWrapping;
    const coldGrate = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.15),
      new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.45, metalness: 0.55 })
    );
    coldGrate.rotation.x = -Math.PI / 2;
    coldGrate.position.set(8.0, 0.008, 0.0);
    this.scene.add(coldGrate);

    [-0.6, 0.6].forEach((gz) => {
      const aisleStrip = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.014, 0.025),
        new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 1.5, toneMapped: false })
      );
      aisleStrip.position.set(8.0, 0.007, gz);
      this.scene.add(aisleStrip);
    });

    // Overhead FM-200 Red Fire Suppression Pipe & Fiber Conduit Trunk
    const pipeMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.35, metalness: 0.65 });
    const firePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 7.2, 12), pipeMat);
    firePipe.rotation.z = Math.PI / 2;
    firePipe.position.set(8.0, 2.94, 0.45);
    const fiberTrunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 7.2, 12),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4, metalness: 0.4 })
    );
    fiberTrunk.rotation.z = Math.PI / 2;
    fiberTrunk.position.set(8.0, 2.94, -0.45);
    this.scene.add(firePipe, fiberTrunk);

    // Subtle Floor-Level Emergency Lighting (Red & Amber -> Emerald when Room 3 Contained)
    [
      { x: 5.4, z: -2.92, col: '#ef4444' },
      { x: 10.9, z: 2.92, col: '#f59e0b' },
    ].forEach((em) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.045, 0.045),
        new THREE.MeshStandardMaterial({ color: em.col, emissive: em.col, emissiveIntensity: 2.2, toneMapped: false })
      );
      strip.position.set(em.x, 0.1, em.z);
      const emLight = new THREE.PointLight(em.col, 0.65, 3.4, 1.3);
      emLight.position.set(em.x, 0.25, em.z + (em.z < 0 ? 0.35 : -0.35));
      this.scene.add(strip, emLight);
      this.r3EmergencyStrips.push({ strip, light: emLight, origCol: em.col });
    });

    // 19" Enterprise Rack (Switch, Firewall, Router, Server Console)
    const rackFrame = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.8), rackMetal);
    base.position.y = 0.03;
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.8), rackMetal);
    top.position.y = 2.08;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.1, 0.04), rackMetal);
    back.position.set(0, 1.05, -0.38);
    rackFrame.add(base, top, back);
    [[-0.39, -0.36], [0.39, -0.36], [-0.39, 0.36], [0.39, 0.36]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.1, 0.05), railMat);
      post.position.set(px, 1.05, pz);
      rackFrame.add(post);
    });
    rackFrame.position.set(10.05, 0, -2.0);
    rackFrame.rotation.y = -0.3;
    this.scene.add(rackFrame);

    // Cool-toned Blue/White LED Strip Lighting along front Rack Posts
    const rackLedMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 1.45,
      toneMapped: false,
    });
    [-0.39, 0.39].forEach((lx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.98, 0.022), rackLedMat);
      const pos = new THREE.Vector3(lx, 1.05, 0.39).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.3);
      strip.position.copy(rackFrame.position).add(pos);
      strip.rotation.y = -0.3;
      this.scene.add(strip);
    });
    const rackGlow = new THREE.PointLight('#38bdf8', 0.65, 3.8, 1.2);
    rackGlow.position.set(9.65, 1.25, -1.45);
    this.scene.add(rackGlow);

    const mountUnit = (y, h, tex, ledColor, unitKey) => {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, h, 0.6),
        [rackMetal, rackMetal, rackMetal, rackMetal, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }), rackMetal]
      );
      grp.add(box);
      const unitLeds = [];
      for (let i = 0; i < 6; i++) {
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.01, 8, 8),
          new THREE.MeshStandardMaterial({ color: ledColor, emissive: ledColor, emissiveIntensity: 2.2 })
        );
        led.position.set(0.06 + i * 0.04, -h * 0.18, 0.306);
        grp.add(led);
        unitLeds.push(led);
        this.blinkingLeds.push({ mesh: led, speed: 3 + i * 1.3, phase: i });
      }
      if (unitKey) this.rackUnitLeds[unitKey] = unitLeds;
      const offset = new THREE.Vector3(0, y, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.3);
      grp.position.copy(rackFrame.position).add(offset);
      grp.rotation.y = -0.3;
      this.scene.add(grp);
      return grp;
    };

    const patchGrp = mountUnit(1.91, 0.12, createRackPanelTexture('PATCH-01 BAY', 'U4 TRUNK -> SW -> FW', '#38bdf8', 8), '#ef4444', 'r3_patch');
    this.registerInteractive('r3_patch', 'Patch Panel & 3D Cabling (PATCH-01)', patchGrp, [9.2, 1.56, -0.84], [10.05, 1.56, -2.0]);

    const swGrp = mountUnit(1.68, 0.14, createRackPanelTexture('SW-DIST-01 SWITCH', '10.20.50.2 · VLAN ACL', '#38bdf8', 8), '#f59e0b', 'r3_switch');
    this.registerInteractive('r3_switch', 'Core Switch (SW-DIST-01)', swGrp, [9.3, 1.65, -0.85], [10.05, 1.68, -2.0]);

    const fwGrp = mountUnit(1.42, 0.16, createRackPanelTexture('FW-EDGE-01 FIREWALL', '10.20.50.254 · ACL', '#e11d48', 8), '#ef4444', 'r3_firewall');
    this.registerInteractive('r3_firewall', 'Edge Firewall (FW-EDGE-01)', fwGrp, [9.3, 1.42, -0.85], [10.05, 1.42, -2.0]);

    const rtrGrp = mountUnit(1.16, 0.14, createRackPanelTexture('RTR-CORE-01 ROUTER', '10.20.50.1 · WAN', '#8b5cf6', 6), '#f59e0b', 'r3_router');
    this.registerInteractive('r3_router', 'Core Router (RTR-CORE-01)', rtrGrp, [9.3, 1.18, -0.85], [10.05, 1.16, -2.0]);

    const srvGrp = mountUnit(0.55, 0.36, createRackPanelTexture('SRV-VAULT-01 CONSOLE', '10.20.50.10 · FINAL', '#10b981', 6), '#f59e0b', 'r3_server');
    this.registerInteractive('r3_server', 'Vault Server Console (SRV-VAULT-01)', srvGrp, [9.3, 0.85, -0.85], [10.05, 0.55, -2.0]);

    this.buildRackPatchPuzzle(rackFrame.position, -0.3);

    // Additional Datacenter Server Racks (forming dual rows without obstructing Exit Door path)
    const buildAuxRack = (rx, rz, rotY, tag, ipStart, accentHex) => {
      const grp = new THREE.Group();
      const rBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.78), rackMetal);
      rBase.position.y = 0.03;
      const rTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.78), rackMetal);
      rTop.position.y = 2.08;
      const rCore = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 1.98, 0.72),
        new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.45, metalness: 0.65 })
      );
      rCore.position.y = 1.04;
      rCore.castShadow = true;
      grp.add(rBase, rTop, rCore);

      [-0.38, 0.38].forEach((lx) => {
        const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.94, 0.02), rackLedMat);
        ledStrip.position.set(lx, 1.05, 0.375);
        grp.add(ledStrip);
      });

      const bladeHeights = [1.82, 1.54, 1.26, 0.98, 0.68, 0.36];
      bladeHeights.forEach((by, bi) => {
        const faceplate = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.2),
          new THREE.MeshStandardMaterial({
            map: createRackPanelTexture(`${tag}-U0${bi + 1}`, `${ipStart}.${10 + bi} · NODE`, accentHex, 8),
            roughness: 0.35,
          })
        );
        faceplate.position.set(0, by, 0.365);
        grp.add(faceplate);

        const bColor = bi % 3 === 0 ? '#38bdf8' : bi % 3 === 1 ? '#10b981' : '#f59e0b';
        for (let k = 0; k < 3; k++) {
          const led = new THREE.Mesh(
            new THREE.SphereGeometry(0.01, 6, 6),
            new THREE.MeshStandardMaterial({ color: bColor, emissive: bColor, emissiveIntensity: 2.0 })
          );
          led.position.set(0.08 + k * 0.04, by - 0.04, 0.372);
          grp.add(led);
          this.blinkingLeds.push({ mesh: led, speed: 2.5 + (bi + k) * 0.85, phase: bi + k * 0.6 });
        }
      });

      grp.position.set(rx, 0, rz);
      grp.rotation.y = rotY;
      this.scene.add(grp);
    };

    const auxRacks = [
      { x: 5.25, z: -2.15, rotY: 0.15, tag: 'NODE-N1', ip: '10.20.51', col: '#38bdf8' },
      { x: 5.5, z: 2.15, rotY: Math.PI, tag: 'SAN-S1', ip: '10.20.52', col: '#10b981' },
      { x: 6.55, z: 2.15, rotY: Math.PI, tag: 'APP-S2', ip: '10.20.53', col: '#38bdf8' },
      { x: 7.6, z: 2.15, rotY: Math.PI, tag: 'DB-S3', ip: '10.20.54', col: '#8b5cf6' },
      { x: 9.5, z: 2.15, rotY: Math.PI, tag: 'SEC-S4', ip: '10.20.55', col: '#f59e0b' },
      { x: 10.55, z: 2.15, rotY: Math.PI, tag: 'BAK-S5', ip: '10.20.56', col: '#10b981' },
    ];
    auxRacks.forEach((r) => buildAuxRack(r.x, r.z, r.rotY, r.tag, r.ip, r.col));

    // Overhead datacenter cable tray running above the south server bank
    const cableTray = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.06, 0.35), railMat);
    cableTray.position.set(8.05, 2.38, 2.15);
    this.scene.add(cableTray);

    const southAisleGlow = new THREE.PointLight('#38bdf8', 0.9, 5.5, 1.2);
    southAisleGlow.position.set(7.8, 1.5, 1.3);
    this.scene.add(southAisleGlow);
  }

  buildRackPatchPuzzle(rackPos, rackRotY) {
    this.patchPortGroup.position.copy(rackPos);
    this.patchPortGroup.rotation.y = rackRotY;
    this.scene.add(this.patchPortGroup);

    const portSpecs = [
      { id: 'PATCH_A', label: 'PATCH-A (Patch Out)', x: -0.24, y: 1.91 },
      { id: 'SW_IN', label: 'SW-IN (Switch In)', x: -0.24, y: 1.68 },
      { id: 'SW_OUT', label: 'SW-OUT (Switch Out)', x: 0.24, y: 1.68 },
      { id: 'FW_IN', label: 'FW-IN (Firewall In)', x: -0.24, y: 1.42 },
      { id: 'FW_OUT', label: 'FW-OUT (Firewall Out)', x: 0.24, y: 1.42 },
      { id: 'RTR_IN', label: 'RTR-IN (Router WAN In)', x: -0.24, y: 1.16 },
      { id: 'RTR_BYPASS', label: 'RTR-BYPASS (Attacker Port)', x: 0.24, y: 1.16 },
    ];

    portSpecs.forEach((spec) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(spec.x, spec.y, 0.34);

      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.054, 0.045),
        new THREE.MeshStandardMaterial({ color: spec.id === 'RTR_BYPASS' ? '#450a0a' : '#1e293b', roughness: 0.35, metalness: 0.7 })
      );
      const innerJack = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.032, 0.05),
        new THREE.MeshStandardMaterial({ color: '#020617' })
      );
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.2, toneMapped: false })
      );
      led.position.set(0, 0.038, 0.012);

      // Generous invisible raycast collider so clicking 3D ports feels snappy
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 8, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitMesh.userData.patchPortId = spec.id;
      hitMesh.userData.label = `RJ45 Port: ${spec.label}`;
      housing.userData.patchPortId = spec.id;
      housing.userData.label = `RJ45 Port: ${spec.label}`;
      led.userData.patchPortId = spec.id;
      led.userData.label = `RJ45 Port: ${spec.label}`;

      pGrp.add(housing, innerJack, led, hitMesh);
      this.patchPortGroup.add(pGrp);
      this.patchPorts.set(spec.id, { ...spec, led, housing, localPos: new THREE.Vector3(spec.x, spec.y, 0.365) });
    });

    // 3 3D Cat6 Patch Cables (Valid links rendered White; single misrouted link rendered Red)
    const colors = ['#f1f5f9', '#ef4444', '#f1f5f9'];
    colors.forEach((col, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col === '#ef4444' ? '#ef4444' : '#64748b',
        emissiveIntensity: col === '#ef4444' ? 0.95 : 0.25,
        roughness: 0.35,
        metalness: 0.2,
      });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      const plugA = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.036), new THREE.MeshStandardMaterial({ color: col }));
      const plugB = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.036), new THREE.MeshStandardMaterial({ color: col }));
      this.patchPortGroup.add(mesh, plugA, plugB);
      this.patchCables.push({ idx, color: col, mesh, plugA, plugB, a: null, b: null });
    });

    this.previewCableMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#fde047', emissiveIntensity: 1.5, toneMapped: false })
    );
    this.previewCableMesh.visible = false;
    this.patchPortGroup.add(this.previewCableMesh);

    this.resetPatchCables();
  }

  setRoom3Contained(contained) {
    if (this.r2ThreatBarMat) {
      this.r2ThreatBarMat.color.set(contained ? '#a7f3d0' : '#fecdd3');
      this.r2ThreatBarMat.emissive.set(contained ? '#10b981' : '#ef4444');
    }
    this.r3EmergencyStrips.forEach((item) => {
      const col = contained ? '#10b981' : item.origCol;
      item.strip.material.color.set(col);
      item.strip.material.emissive.set(col);
      item.light.color.set(col);
    });
  }

  updatePreviewCable(targetPortId) {
    if (!this.previewCableMesh) return;
    if (this.heldCableIdx === null || !targetPortId || !this.patchPorts.has(targetPortId)) {
      this.previewCableMesh.visible = false;
      return;
    }
    const c = this.patchCables[this.heldCableIdx];
    const anchorId = c.a || c.b;
    if (!anchorId || anchorId === targetPortId) {
      this.previewCableMesh.visible = false;
      return;
    }
    const start = this.patchPorts.get(anchorId).localPos.clone();
    const end = this.patchPorts.get(targetPortId).localPos.clone();
    const mid = start.clone().lerp(end, 0.5);
    mid.z += 0.2;
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    this.previewCableMesh.geometry.dispose();
    this.previewCableMesh.geometry = new THREE.TubeGeometry(curve, 16, 0.006, 8, false);
    this.previewCableMesh.visible = true;
  }

  resetPatchCables() {
    this.heldCableIdx = null;
    this.heldFromEnd = null;
    this.patchSolved = false;
    if (this.patchCables.length === 3) {
      // Two valid White trunks already in place; ONE Red cable misrouted through RTR_BYPASS
      this.patchCables[0].a = 'PATCH_A';
      this.patchCables[0].b = 'SW_IN';
      this.patchCables[1].a = 'SW_OUT';
      this.patchCables[1].b = 'RTR_BYPASS';
      this.patchCables[2].a = 'FW_OUT';
      this.patchCables[2].b = 'RTR_IN';
      this.updatePatchCablesVisuals();
    }
    this.setRackUnitStatus('r3_patch', false);
    this.setRackUnitStatus('r3_firewall', false);
    this.setRackUnitStatus('r3_switch', false);
    this.setRackUnitStatus('r3_router', false);
    this.setRackUnitStatus('r3_server', false);
    this.setRoom3Contained(false);
    this.updatePreviewCable(null);
  }

  setRackUnitStatus(unitKey, ok) {
    const leds = this.rackUnitLeds[unitKey];
    if (!leds) return;
    const hex = ok ? 0x10b981 : unitKey === 'r3_patch' || unitKey === 'r3_firewall' ? 0xef4444 : 0xf59e0b;
    leds.forEach((led) => {
      led.material.color.setHex(hex);
      led.material.emissive.setHex(hex);
    });
  }

  _hasPair(p1, p2) {
    return this.patchCables.some((c) => (c.a === p1 && c.b === p2) || (c.a === p2 && c.b === p1));
  }

  _findPortCable(portId) {
    for (const c of this.patchCables) {
      if (c.a === portId) return { cable: c, end: 'a' };
      if (c.b === portId) return { cable: c, end: 'b' };
    }
    return null;
  }

  handlePatchPortClick(portId) {
    const port = this.patchPorts.get(portId);
    if (!port) return null;
    sfx.cableSnap();

    if (this.heldCableIdx === null) {
      // Pick up attached cable end, OR if clicking empty port check if there's an unplugged loose end we can attach directly
      const found = this._findPortCable(portId);
      if (found) {
        this.heldCableIdx = found.cable.idx;
        this.heldFromEnd = found.end;
        found.cable[found.end] = null;
        this.updatePatchCablesVisuals();
        const state = this.getPatchState();
        this.onPatchChange?.(state, `Unplugged cable from ${port.label}. Click target RJ45 port to plug in.`);
        return state;
      }
      // If clicking an empty socket and cable 2 (or any cable) has an unplugged loose end, snap it right in!
      const dangling = this.patchCables.find((c) => c.a === null || c.b === null);
      if (dangling) {
        const freeEnd = dangling.a === null ? 'a' : 'b';
        dangling[freeEnd] = portId;
        this.updatePatchCablesVisuals();
        const state = this.getPatchState();
        this.onPatchChange?.(state, `Plugged loose cable end into ${port.label}.`);
        return state;
      }
      return this.getPatchState();
    }

    // Currently holding a cable end -> plug into target portId (swapping/unplugging existing if needed)
    const heldCable = this.patchCables[this.heldCableIdx];
    const existing = this._findPortCable(portId);
    if (existing && existing.cable.idx !== heldCable.idx) {
      // Swap: unplug existing cable end so user isn't blocked
      const oldEnd = existing.end;
      existing.cable[oldEnd] = null;
      heldCable[this.heldFromEnd] = portId;
      this.heldCableIdx = existing.cable.idx;
      this.heldFromEnd = oldEnd;
      this.updatePatchCablesVisuals();
      const state = this.getPatchState();
      this.onPatchChange?.(state, `Swapped cable into ${port.label}. Now holding displaced cable end!`);
      return state;
    }

    heldCable[this.heldFromEnd] = portId;
    this.heldCableIdx = null;
    this.heldFromEnd = null;
    this.updatePatchCablesVisuals();
    const state = this.getPatchState();
    this.onPatchChange?.(
      state,
      state.solved ? 'ALL 3 PATCH TRUNKS VERIFIED! Traffic cleanly routed Patch -> Switch -> Firewall -> Router.' : `Connected cable to ${port.label}.`
    );
    return state;
  }

  getPatchState() {
    const link1 = this._hasPair('PATCH_A', 'SW_IN');
    const link2 = this._hasPair('SW_OUT', 'FW_IN');
    const link3 = this._hasPair('FW_OUT', 'RTR_IN');
    const bypassClear = !this._findPortCable('RTR_BYPASS');
    const solved = link1 && link2 && link3 && bypassClear;
    this.patchSolved = solved;
    return {
      link1,
      link2,
      link3,
      bypassClear,
      solved,
      heldCableIdx: this.heldCableIdx,
      connections: this.patchCables.map((c) => ({ idx: c.idx, color: c.color, a: c.a, b: c.b })),
    };
  }

  updatePatchCablesVisuals() {
    const link1 = this._hasPair('PATCH_A', 'SW_IN');
    const link2 = this._hasPair('SW_OUT', 'FW_IN');
    const link3 = this._hasPair('FW_OUT', 'RTR_IN');
    const bypassOccupied = Boolean(this._findPortCable('RTR_BYPASS'));

    const portGreen = {
      PATCH_A: link1,
      SW_IN: link1,
      SW_OUT: link2,
      FW_IN: link2,
      FW_OUT: link3,
      RTR_IN: link3,
      RTR_BYPASS: false,
    };

    this.patchPorts.forEach((p, id) => {
      const heldMatches =
        this.heldCableIdx !== null &&
        (this.patchCables[this.heldCableIdx].a === id || this.patchCables[this.heldCableIdx].b === id);
      const col =
        id === 'RTR_BYPASS'
          ? bypassOccupied
            ? 0xef4444
            : 0x334155
          : portGreen[id]
          ? 0x10b981
          : heldMatches
          ? 0xfacc15
          : 0xef4444;
      p.led.material.color.setHex(col);
      p.led.material.emissive.setHex(col);
      p.led.material.emissiveIntensity = id === 'RTR_BYPASS' && !bypassOccupied ? 0.3 : 2.3;
    });

    this.setRackUnitStatus('r3_patch', link1 && link2 && link3 && !bypassOccupied);

    this.patchCables.forEach((c) => {
      const isCorrectCable =
        (c.a === 'PATCH_A' && c.b === 'SW_IN') ||
        (c.a === 'SW_IN' && c.b === 'PATCH_A') ||
        (c.a === 'SW_OUT' && c.b === 'FW_IN') ||
        (c.a === 'FW_IN' && c.b === 'SW_OUT') ||
        (c.a === 'FW_OUT' && c.b === 'RTR_IN') ||
        (c.a === 'RTR_IN' && c.b === 'FW_OUT');

      const cHex = isCorrectCable ? '#f1f5f9' : '#ef4444';
      c.mesh.material.color.set(cHex);
      c.mesh.material.emissive.set(isCorrectCable ? '#64748b' : '#ef4444');
      c.mesh.material.emissiveIntensity = isCorrectCable ? 0.25 : 0.95;
      c.plugA.material.color.set(cHex);
      c.plugB.material.color.set(cHex);

      const posA = c.a ? this.patchPorts.get(c.a).localPos.clone() : null;
      const posB = c.b ? this.patchPorts.get(c.b).localPos.clone() : null;

      if (!posA && !posB) {
        c.mesh.visible = false;
        c.plugA.visible = false;
        c.plugB.visible = false;
        return;
      }

      const start = posA || posB.clone().add(new THREE.Vector3(0.09, -0.22, 0.14));
      const end = posB || posA.clone().add(new THREE.Vector3(-0.08, -0.24, 0.16));
      c.mesh.visible = true;
      c.plugA.visible = true;
      c.plugB.visible = true;
      c.plugA.position.copy(start);
      c.plugB.position.copy(end);

      const mid = start.clone().lerp(end, 0.5);
      mid.z += 0.14 + (c.idx - 1) * 0.03;
      mid.y -= 0.07;
      mid.x += (c.idx - 1) * 0.04;
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      c.mesh.geometry.dispose();
      c.mesh.geometry = new THREE.TubeGeometry(curve, 20, 0.0085, 8, false);
    });
  }

  setDrawerOpen(id, open) {
    const mesh = id === 'r1_drawer' ? this.r1DrawerMesh : this.r2DrawerMesh;
    if (!mesh) return;
    gsap.to(mesh.position, { z: open ? 0.25 : 0, duration: 0.45, ease: 'power2.out' });
  }

  unlockPcVisual(roomNum, unlocked) {
    if (roomNum === 1 && this.r1ScreenMesh) {
      const tex = createWindowsScreenTexture(unlocked);
      this.r1ScreenMesh.material.map = tex;
      this.r1ScreenMesh.material.emissiveMap = tex;
      this.r1ScreenMesh.material.needsUpdate = true;
    }
    if (roomNum === 2 && this.r2ScreenMesh) {
      const tex = createLinuxScreenTexture(unlocked);
      this.r2ScreenMesh.material.map = tex;
      this.r2ScreenMesh.material.emissiveMap = tex;
      this.r2ScreenMesh.material.needsUpdate = true;
    }
  }

  applyCameraFromPlayer() {
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  shortestAngleTarget(current, target) {
    return current + Math.atan2(Math.sin(target - current), Math.cos(target - current));
  }

  focusObject(id) {
    const view = this.cameraTargets.get(id);
    if (!view) return;
    this.isFocusedOnObject = true;
    this.exitPointerLock();

    const m = new THREE.Matrix4().lookAt(view.position, view.target, new THREE.Vector3(0, 1, 0));
    const e = new THREE.Euler().setFromRotationMatrix(m, 'YXZ');

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.camera.rotation);
    gsap.to(this.camera.position, { x: view.position.x, y: view.position.y, z: view.position.z, duration: 0.7, ease: 'power3.out' });
    gsap.to(this.camera.rotation, { x: e.x, y: this.shortestAngleTarget(this.camera.rotation.y, e.y), z: 0, duration: 0.7, ease: 'power3.out' });
  }

  resetCamera() {
    this.isFocusedOnObject = false;
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.camera.rotation);
    gsap.to(this.camera.position, { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, duration: 0.6, ease: 'power3.out' });
    gsap.to(this.camera.rotation, { x: this.pitch, y: this.shortestAngleTarget(this.camera.rotation.y, this.yaw), z: 0, duration: 0.6, ease: 'power3.out' });
  }

  resetAll() {
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.camera.rotation);
    this.playerPos.copy(START_POS);
    this.yaw = START_YAW;
    this.pitch = START_PITCH;
    this.isFocusedOnObject = false;
    this.isLocked = false;
    this.door1Open = false;
    this.door2Open = false;
    this.exitDoorUnlocked = false;
    this.keys.clear();

    this.unlockPcVisual(1, false);
    this.unlockPcVisual(2, false);
    this.setDrawerOpen('r1_drawer', false);
    this.setSafeOpen(false);
    this.inPatchMode = false;
    this.resetPatchCables();
    this.r1DeskLampOn = true;
    if (this.r1DeskLampLight) this.r1DeskLampLight.intensity = 0.85;
    if (this.r1DeskLampBulb) this.r1DeskLampBulb.material.emissiveIntensity = 1.8;
    this.lastRoomNum = 1;

    [1, 2, 3].forEach((r) => {
      this.roomLights[r] = DEFAULT_ROOM_LIGHTS[r];
      this._applyRoomLightInstant(r, this.roomLights[r]);
    });

    Object.values(this.doors).forEach((d) => {
      d.pivot.rotation.y = 0;
      d.glowLight.intensity = 0;
      d.led.material.color.setHex(0xe11d48);
      d.led.material.emissive.setHex(0xe11d48);
      d.led.material.emissiveIntensity = 2.2;
    });

    this.applyCameraFromPlayer();
    const curRoom = this.playerPos.x < -4 ? 1 : this.playerPos.x < 4 ? 2 : 3;
    if (curRoom !== this.lastRoomNum) {
      this.lastRoomNum = curRoom;
      this.onRoomChange?.(curRoom);
    }
  }

  togglePointerLock() {
    if (this.isPointerLocked) {
      this.exitPointerLock();
    } else if (!this.isLocked && this.movementEnabled) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  hitsCollider(x, z) {
    const pad = 0.25;
    // Partition walls at x=-4 and x=+4 (open doorway at z in [-0.45, 0.45] when unlocked)
    const inDoorGap = Math.abs(z) < 0.45;
    if (Math.abs(x + 4) < 0.24 && (!this.door1Open || !inDoorGap)) return true;
    if (Math.abs(x - 4) < 0.24 && (!this.door2Open || !inDoorGap)) return true;

    return FURNITURE_COLLIDERS.some(
      (c) => x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad
    );
  }

  updatePlayerMovement(dt) {
    if (!this.movementEnabled || this.isLocked || this.isFocusedOnObject) return;
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (forward === 0 && strafe === 0) return;

    const len = Math.hypot(forward, strafe);
    forward /= len;
    strafe /= len;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const dx = (-sinY * forward + cosY * strafe) * WALK_SPEED * dt;
    const dz = (-cosY * forward - sinY * strafe) * WALK_SPEED * dt;

    const nextX = THREE.MathUtils.clamp(this.playerPos.x + dx, -11.6, 11.5);
    if (!this.hitsCollider(nextX, this.playerPos.z)) this.playerPos.x = nextX;

    const nextZ = THREE.MathUtils.clamp(this.playerPos.z + dz, -2.7, 2.7);
    if (!this.hitsCollider(this.playerPos.x, nextZ)) this.playerPos.z = nextZ;

    this.stepTimer += dt;
    if (this.stepTimer >= 0.42) {
      this.stepTimer = 0;
      sfx.step();
    }

    this.applyCameraFromPlayer();
    const curRoom = this.playerPos.x < -4 ? 1 : this.playerPos.x < 4 ? 2 : 3;
    if (curRoom !== this.lastRoomNum) {
      this.lastRoomNum = curRoom;
      this.onRoomChange?.(curRoom);
    }
  }

  setHoveredHighlight(id) {
    if (this.hoveredId === id) return;
    if (this.hoveredId && this.interactiveGroups.has(this.hoveredId)) {
      this.setGroupTint(this.interactiveGroups.get(this.hoveredId), false);
    }
    this.hoveredId = id;
    if (id && this.interactiveGroups.has(id)) {
      this.setGroupTint(this.interactiveGroups.get(id), true);
    }
  }

  setGroupTint(group, active) {
    group.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        if (!mat || !('emissive' in mat)) return;
        if (mat.userData.origEmissive === undefined) {
          mat.userData.origEmissive = mat.emissive.getHex();
          mat.userData.origEmissiveIntensity = mat.emissiveIntensity ?? 1;
        }
        if (active) {
          if (mat.userData.origEmissive === 0) {
            mat.emissive.setHex(0x0ea5e9);
            mat.emissiveIntensity = 0.28;
          } else {
            mat.emissiveIntensity = Math.min(3.5, mat.userData.origEmissiveIntensity + 0.35);
          }
        } else {
          mat.emissive.setHex(mat.userData.origEmissive);
          mat.emissiveIntensity = mat.userData.origEmissiveIntensity;
        }
      });
    });
  }

  raycastPatchPorts(clientX, clientY) {
    if (this.patchPorts.size === 0) return [];
    if (this.isPointerLocked) {
      this.pointer.set(0, 0);
    } else {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(this.patchPortGroup.children, true);
  }

  raycastInteract(clientX, clientY) {
    if (this.isPointerLocked) {
      this.pointer.set(0, 0);
    } else {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(Array.from(this.interactiveGroups.values()), true);
  }

  handleInteractId(id) {
    if (id.startsWith('lightSwitch')) {
      const roomNum = Number(id.replace('lightSwitch', ''));
      this.onToggleRoomLight?.(roomNum);
      return;
    }
    if (id === 'r1_deskLamp') {
      const on = this.toggleFinanceDeskLamp();
      this.onSelect?.(on ? '__lamp_on' : '__lamp_off');
      return;
    }
    this.focusObject(id);
    this.onSelect?.(id);
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    this._onPointerMove = (e) => {
      if (this.inPatchMode) {
        const pHits = this.raycastPatchPorts(e.clientX, e.clientY).filter((h) => h.object.userData.patchPortId);
        if (pHits.length > 0 && pHits[0].distance < 5.5) {
          const pid = pHits[0].object.userData.patchPortId;
          this.updatePreviewCable(pid);
          this.container.classList.add('hovering');
          this.onHover?.({ id: pid, label: pHits[0].object.userData.label }, e);
        } else {
          this.updatePreviewCable(null);
          this.container.classList.remove('hovering');
          this.onHover?.(null, e);
        }
        return;
      }

      if (this.isLocked) {
        this.setHoveredHighlight(null);
        this.onHover?.(null, e);
        return;
      }
      if (this.isPointerLocked) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.15, 1.15);
        this.applyCameraFromPlayer();
      } else if (this.isDragging && !this.isFocusedOnObject) {
        const dx = e.clientX - this.lastDragPos.x;
        const dy = e.clientY - this.lastDragPos.y;
        this.lastDragPos = { x: e.clientX, y: e.clientY };
        this.yaw += dx * 0.0035;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0035, -1.15, 1.15);
        this.applyCameraFromPlayer();
      }

      const pHits = this.raycastPatchPorts(e.clientX, e.clientY).filter((h) => h.object.userData.patchPortId);
      if (pHits.length > 0 && pHits[0].distance < 4.5) {
        this.setHoveredHighlight(null);
        this.container.classList.add('hovering');
        this.onHover?.({ id: pHits[0].object.userData.patchPortId, label: pHits[0].object.userData.label }, e);
        return;
      }

      const hits = this.raycastInteract(e.clientX, e.clientY);
      if (hits.length > 0 && hits[0].distance < 7.5) {
        const { interactiveId: id, label } = hits[0].object.userData;
        this.setHoveredHighlight(id);
        this.container.classList.add('hovering');
        this.onHover?.({ id, label }, e);
      } else {
        this.setHoveredHighlight(null);
        this.container.classList.remove('hovering');
        this.onHover?.(null, e);
      }
    };

    this._onPointerDown = (e) => {
      if (e.button !== 0 || (this.isLocked && !this.inPatchMode)) return;
      this.isDragging = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastDragPos = { x: e.clientX, y: e.clientY };
    };

    this._onPointerUp = (e) => {
      const wasDragging = this.isDragging;
      this.isDragging = false;
      if (!wasDragging || (this.isLocked && !this.inPatchMode)) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (!this.isPointerLocked && dist > 6) return;

      const pHits = this.raycastPatchPorts(e.clientX, e.clientY).filter((h) => h.object.userData.patchPortId);
      if (pHits.length > 0 && pHits[0].distance < (this.inPatchMode ? 5.5 : 4.5)) {
        this.handlePatchPortClick(pHits[0].object.userData.patchPortId);
        return;
      }
      if (this.inPatchMode) return;

      const hits = this.raycastInteract(e.clientX, e.clientY);
      if (hits.length > 0 && hits[0].distance < 7.5) {
        const id = hits[0].object.userData.interactiveId;
        if (id) this.handleInteractId(id);
      }
    };

    this._onPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === dom;
      this.onPointerLockChange?.(this.isPointerLocked);
    };

    this._onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyE' && this.hoveredId && !this.isLocked) {
        this.handleInteractId(this.hoveredId);
        return;
      }
      this.keys.add(e.code);
    };

    this._onKeyUp = (e) => this.keys.delete(e.code);

    this._onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth;
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };

    dom.addEventListener('pointermove', this._onPointerMove);
    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('resize', this._onResize);
  }

  animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this.animate());

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) * 0.001);
    this.lastFrameTime = now;

    this.updatePlayerMovement(dt);

    const t = now * 0.001;
    for (const item of this.blinkingLeds) {
      const pulse = Math.sin(t * item.speed + item.phase);
      item.mesh.material.emissiveIntensity = pulse > 0.1 ? 2.4 : 0.35;
    }
    if (!this.roomLights[1] && this.r1FlickerPanels.length > 0) {
      const flicker = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.72 ? 0.04 : 0.16;
      this.r1FlickerPanels.forEach((mat) => {
        mat.emissiveIntensity = flicker;
      });
    }

    this.composer.render();
  }

  dispose() {
    this.disposed = true;
    this.exitPointerLock();
    window.removeEventListener('pointerup', this._onPointerUp);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
