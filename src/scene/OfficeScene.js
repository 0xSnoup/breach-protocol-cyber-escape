import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import gsap from 'gsap';
import {
  createCarpetTexture,
  createWoodTexture,
  createLaptopScreenTexture,
  createMonitorScreenTexture,
  createNetworkDiagramTexture,
  createRackPanelTexture,
  createStickyNoteTexture,
} from './textures.js';

const START_POS = new THREE.Vector3(0.0, 1.62, 2.05);
const START_YAW = 0.02;
const START_PITCH = -0.14;
const WALK_SPEED = 2.6;

// Simple AABB furniture colliders in XZ plane (minX, maxX, minZ, maxZ)
const COLLIDERS = [
  { minX: -2.25, maxX: 0.35, minZ: -2.25, maxZ: -0.45 }, // Desk + Chair + Trashcan
  { minX: -3.15, maxX: -2.35, minZ: -2.65, maxZ: -1.8 }, // Filing Cabinet
  { minX: 1.98, maxX: 3.12, minZ: -2.5, maxZ: -1.4 }, // Server Rack
];

export class OfficeScene {
  constructor(container, { onHover, onSelect, onToggleElectricity, onPointerLockChange }) {
    this.container = container;
    this.onHover = onHover;
    this.onSelect = onSelect;
    this.onToggleElectricity = onToggleElectricity;
    this.onPointerLockChange = onPointerLockChange;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070a10');
    this.scene.fog = new THREE.Fog('#070a10', 6.5, 13);

    this.camera = new THREE.PerspectiveCamera(
      58,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.08,
      40
    );
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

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

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hoveredId = null;

    this.interactiveGroups = new Map();
    this.cameraTargets = new Map();
    this.blinkingLeds = [];
    this.ceilingPanels = [];
    this.laptopScreenMesh = null;
    this.hemiLight = null;
    this.mainDirLight = null;
    this.emergencyLight = null;
    this.doorGlowLight = null;
    this.doorPivot = null;
    this.doorBadgeLed = null;
    this.drawerMesh = null;
    this.networkSpot = null;
    this.switchLever = null;
    this.switchLed = null;

    this.applyCameraFromPlayer();
    this.setupLighting();
    this.initEnvironment();
    this.bindEvents();
    this.animate();
  }

  setupLighting() {
    this.hemiLight = new THREE.HemisphereLight('#94a3b8', '#0f172a', 0.58);
    this.scene.add(this.hemiLight);

    // Main overhead corporate ceiling fixture light
    this.mainDirLight = new THREE.DirectionalLight('#dbeafe', 1.15);
    this.mainDirLight.position.set(-1.5, 3.0, 2.2);
    this.mainDirLight.castShadow = true;
    this.mainDirLight.shadow.mapSize.set(2048, 2048);
    this.mainDirLight.shadow.camera.near = 0.5;
    this.mainDirLight.shadow.camera.far = 12;
    this.mainDirLight.shadow.camera.left = -4.5;
    this.mainDirLight.shadow.camera.right = 4.5;
    this.mainDirLight.shadow.camera.top = 4.5;
    this.mainDirLight.shadow.camera.bottom = -4.5;
    this.mainDirLight.shadow.bias = -0.0005;
    this.scene.add(this.mainDirLight);

    // Desk monitor / laptop cool glow (remains on even during blackout)
    const deskGlow = new THREE.PointLight('#38bdf8', 0.9, 3.6);
    deskGlow.position.set(-1.1, 1.35, -1.0);
    this.scene.add(deskGlow);

    // Subtle red emergency light over door / security perimeter (remains on)
    this.emergencyLight = new THREE.PointLight('#e11d48', 0.6, 4.5);
    this.emergencyLight.position.set(-3.1, 2.55, 1.4);
    this.scene.add(this.emergencyLight);

    // Network rack accent spotlight
    this.networkSpot = new THREE.SpotLight('#38bdf8', 1.15, 6.2, Math.PI * 0.28, 0.5);
    this.networkSpot.position.set(1.6, 2.75, -0.35);
    this.networkSpot.target.position.set(2.55, 1.1, -1.65);
    this.scene.add(this.networkSpot);
    this.scene.add(this.networkSpot.target);
  }

  async initEnvironment() {
    const hasCustomGlb = await this.checkOptionalOfficeGlb();
    if (hasCustomGlb) {
      try {
        await this.loadExternalOfficeGlb('/models/office.glb');
        return;
      } catch (err) {
        console.warn('[OfficeScene] Failed loading /models/office.glb, using procedural corporate office:', err);
      }
    }
    this.buildProceduralOffice();
  }

  async checkOptionalOfficeGlb() {
    try {
      const res = await fetch('/models/office.glb', { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      return res.ok && !contentType.includes('text/html');
    } catch {
      return false;
    }
  }

  loadExternalOfficeGlb(url) {
    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => {
          const names = [];
          gltf.scene.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              names.push(obj.name || '(unnamed)');
            }
          });
          console.info('[OfficeScene] Loaded /models/office.glb meshes:', names);
          this.scene.add(gltf.scene);
          resolve();
        },
        undefined,
        reject
      );
    });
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

  buildProceduralOffice() {
    this.buildArchitecture();
    this.buildWorkstationCorner();
    this.buildNetworkCorner();

    console.info(
      '[OfficeScene] Procedural office ready. Interactive objects:',
      Array.from(this.interactiveGroups.keys())
    );
  }

  buildArchitecture() {
    const carpetTex = createCarpetTexture();
    carpetTex.repeat.set(8, 6);
    carpetTex.wrapS = THREE.RepeatWrapping;
    carpetTex.wrapT = THREE.RepeatWrapping;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 6.2),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.92, metalness: 0.05 })
    );
    floor.name = 'Office_Floor';
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#1a2230', roughness: 0.85, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6, metalness: 0.25 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.1, 0.14), wallMat);
    backWall.position.set(0, 1.55, -2.9);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 6.2), wallMat);
    leftWall.position.set(-3.7, 1.55, 0);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 6.2), wallMat);
    rightWall.position.set(3.7, 1.55, 0);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.1, 0.14), wallMat);
    frontWall.position.set(0, 1.55, 3.1);
    this.scene.add(frontWall);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 6.2),
      new THREE.MeshStandardMaterial({ color: '#0f1622', roughness: 0.9 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.1;
    this.scene.add(ceiling);

    [
      [-1.1, -1.0],
      [1.8, -1.0],
    ].forEach(([lx, lz]) => {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.04, 0.65),
        new THREE.MeshStandardMaterial({
          color: '#e2e8f0',
          emissive: '#bfdbfe',
          emissiveIntensity: 0.55,
        })
      );
      panel.position.set(lx, 3.07, lz);
      this.scene.add(panel);
      this.ceilingPanels.push(panel);
    });

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 0.04), trimMat);
    backTrim.position.set(0, 0.06, -2.81);
    this.scene.add(backTrim);

    const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 0.08), trimMat);
    windowFrame.position.set(-0.9, 1.78, -2.83);
    this.scene.add(windowFrame);

    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.26, 1.22),
      new THREE.MeshStandardMaterial({
        color: '#1e3a5f',
        emissive: '#0c1e35',
        emissiveIntensity: 0.4,
        roughness: 0.15,
        metalness: 0.2,
      })
    );
    glassPane.position.set(-0.9, 1.78, -2.78);
    this.scene.add(glassPane);

    // Office Door (Left wall) with Pivot for opening animation
    const doorGroup = new THREE.Group();
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 1.05), trimMat);
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(0.04, 0, -0.46);
    const doorLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.16, 0.92),
      new THREE.MeshStandardMaterial({ color: '#3b2c22', roughness: 0.65 })
    );
    doorLeaf.position.set(0, 0, 0.46);
    const doorWindow = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.7, 0.2),
      new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#334155', emissiveIntensity: 0.3 })
    );
    doorWindow.position.set(0, 0.35, 0.26);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.04, 0.14),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 })
    );
    handle.position.set(0.05, -0.08, 0.78);
    this.doorPivot.add(doorLeaf, doorWindow, handle);

    const badgeReader = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.16, 0.1),
      new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.3 })
    );
    badgeReader.position.set(0.09, 0.05, 0.62);
    this.doorBadgeLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#e11d48', emissiveIntensity: 2.0 })
    );
    this.doorBadgeLed.position.set(0.125, 0.09, 0.62);
    this.blinkingLeds.push({ mesh: this.doorBadgeLed, speed: 2.2, phase: 0 });

    const emergencyBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#e11d48', emissiveIntensity: 1.8 })
    );
    emergencyBeacon.rotation.z = Math.PI / 2;
    emergencyBeacon.position.set(0.09, 1.35, 0);

    this.doorGlowLight = new THREE.PointLight('#10b981', 0, 3.6);
    this.doorGlowLight.position.set(0.45, 1.2, 0);

    doorGroup.add(doorFrame, this.doorPivot, badgeReader, this.doorBadgeLed, emergencyBeacon, this.doorGlowLight);
    doorGroup.position.set(-3.62, 1.12, 1.4);
    this.scene.add(doorGroup);
    this.registerInteractive(
      'officeDoor',
      'Office Exit Door & Badge Reader',
      doorGroup,
      [-2.05, 1.35, 1.4],
      [-3.55, 1.2, 1.4]
    );

    // Wall Light / Electricity Switch beside Office Door
    const switchBoxGroup = new THREE.Group();
    const wallPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.18, 0.11),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.2 })
    );
    this.switchLever = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.06, 0.04),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })
    );
    this.switchLever.position.set(0.018, 0, 0);
    this.switchLever.rotation.z = -0.35; // ON position

    this.switchLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#facc15', emissiveIntensity: 2.2 })
    );
    this.switchLed.position.set(0.02, 0.055, 0);

    switchBoxGroup.add(wallPlate, this.switchLever, this.switchLed);
    switchBoxGroup.position.set(-3.61, 1.25, 0.62);
    this.scene.add(switchBoxGroup);
    this.registerInteractive(
      'lightSwitch',
      'Wall Electricity Switch (Lights ON/OFF)',
      switchBoxGroup,
      [-2.8, 1.32, 0.62],
      [-3.61, 1.25, 0.62]
    );
  }

  buildWorkstationCorner() {
    const woodTex = createWoodTexture();
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55, metalness: 0.08 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 });
    const darkPlasticMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.25 });

    const deskGroup = new THREE.Group();
    deskGroup.name = 'Office_Desk';
    const desktop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.95), woodMat);
    desktop.position.y = 0.76;
    desktop.castShadow = true;
    desktop.receiveShadow = true;
    deskGroup.add(desktop);

    [
      [-0.95, 0.37, -0.4],
      [0.95, 0.37, -0.4],
      [-0.95, 0.37, 0.4],
      [0.95, 0.37, 0.4],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.06), steelMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      deskGroup.add(leg);
    });

    const deskMat = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.008, 0.42),
      new THREE.MeshStandardMaterial({ color: '#0b1120', roughness: 0.88 })
    );
    deskMat.position.set(-0.1, 0.794, 0.08);
    deskGroup.add(deskMat);

    deskGroup.position.set(-1.1, 0, -1.65);
    this.scene.add(deskGroup);

    // Interactive Desk Drawer under right side of desk
    const drawerGroup = new THREE.Group();
    const drawerHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.52), steelMat);
    drawerHousing.position.y = 0.62;
    this.drawerMesh = new THREE.Group();
    const drawerFront = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.04), woodMat);
    drawerFront.position.set(0, 0.62, 0.27);
    const drawerPull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.03), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85 }));
    drawerPull.position.set(0, 0.62, 0.3);
    this.drawerMesh.add(drawerFront, drawerPull);
    drawerGroup.add(drawerHousing, this.drawerMesh);
    drawerGroup.position.set(-0.36, 0, -1.65);
    this.scene.add(drawerGroup);
    this.registerInteractive(
      'deskDrawer',
      'Employee Desk Drawer (Credentials)',
      drawerGroup,
      [-0.36, 0.85, -0.82],
      [-0.36, 0.62, -1.55]
    );

    const chairGroup = new THREE.Group();
    chairGroup.name = 'Employee_Chair';
    const fabricMat = new THREE.MeshStandardMaterial({ color: '#1e2533', roughness: 0.85 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), fabricMat);
    seat.position.y = 0.47;
    seat.castShadow = true;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.07), fabricMat);
    backrest.position.set(0, 0.82, 0.24);
    backrest.rotation.x = -0.08;
    backrest.castShadow = true;
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 12), steelMat);
    cylinder.position.y = 0.26;
    const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.05, 5), steelMat);
    baseHub.position.y = 0.06;
    [-0.28, 0.28].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.32), darkPlasticMat);
      arm.position.set(ax, 0.64, 0.02);
      chairGroup.add(arm);
    });
    chairGroup.add(seat, backrest, cylinder, baseHub);
    chairGroup.position.set(-1.15, 0, -0.78);
    chairGroup.rotation.y = 0.35;
    this.scene.add(chairGroup);

    const laptopGroup = new THREE.Group();
    const silverMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75, roughness: 0.28 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.26), silverMat);
    base.castShadow = true;
    const keyboardDeck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.005, 0.14), darkPlasticMat);
    keyboardDeck.position.set(0, 0.01, -0.03);
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.01, -0.13);
    lidGroup.rotation.x = -0.32;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.25, 0.012), silverMat);
    lid.position.set(0, 0.125, 0);
    const screenTex = createLaptopScreenTexture(false);
    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissive: '#ffffff',
      emissiveMap: screenTex,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    this.laptopScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.22), screenMat);
    this.laptopScreenMesh.position.set(0, 0.125, 0.007);
    lidGroup.add(lid, this.laptopScreenMesh);
    laptopGroup.add(base, keyboardDeck, lidGroup);
    laptopGroup.position.set(-1.35, 0.8, -1.62);
    laptopGroup.rotation.y = 0.16;
    this.scene.add(laptopGroup);
    this.registerInteractive(
      'laptop',
      'Employee Laptop (j.mansour)',
      laptopGroup,
      [-1.25, 1.15, -1.0],
      [-1.35, 0.9, -1.62]
    );

    const monitorGroup = new THREE.Group();
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.18), steelMat);
    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.04), steelMat);
    standNeck.position.set(0, 0.12, -0.04);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.39, 0.03), darkPlasticMat);
    bezel.position.set(0, 0.31, 0);
    bezel.castShadow = true;
    const monTex = createMonitorScreenTexture();
    const monScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.35),
      new THREE.MeshStandardMaterial({ map: monTex, emissive: '#ffffff', emissiveMap: monTex, emissiveIntensity: 0.6 })
    );
    monScreen.position.set(0, 0.31, 0.017);
    monitorGroup.add(standBase, standNeck, bezel, monScreen);
    monitorGroup.position.set(-0.85, 0.795, -1.9);
    monitorGroup.rotation.y = -0.14;
    this.scene.add(monitorGroup);
    this.registerInteractive(
      'monitor',
      'External Telemetry Monitor',
      monitorGroup,
      [-0.85, 1.18, -1.15],
      [-0.85, 1.08, -1.9]
    );

    const extKb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.14), darkPlasticMat);
    extKb.position.set(-0.88, 0.805, -1.55);
    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.028, 0.11), darkPlasticMat);
    mouse.position.set(-0.56, 0.81, -1.55);
    this.scene.add(extKb, mouse);

    const stickyGroup = new THREE.Group();
    const note1 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.085, 0.085),
      new THREE.MeshStandardMaterial({ map: createStickyNoteTexture('WS-04', 'User: j.mansour'), side: THREE.DoubleSide })
    );
    note1.position.set(-0.56, 0.96, -1.84);
    note1.rotation.y = -0.14;
    const note2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.004, 0.085),
      new THREE.MeshStandardMaterial({ map: createStickyNoteTexture('REMINDER', 'Shred slips!') })
    );
    note2.position.set(-0.42, 0.795, -1.42);
    note2.rotation.y = 0.3;
    stickyGroup.add(note1, note2);
    this.scene.add(stickyGroup);
    this.registerInteractive(
      'stickyNotes',
      'Desk & Monitor Sticky Notes',
      stickyGroup,
      [-0.52, 1.12, -1.12],
      [-0.5, 0.92, -1.68]
    );

    const docsGroup = new THREE.Group();
    const folder1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.015, 0.31),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 })
    );
    const folder2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.012, 0.3),
      new THREE.MeshStandardMaterial({ color: '#93c5fd', roughness: 0.75 })
    );
    folder2.position.set(0.02, 0.014, -0.01);
    folder2.rotation.y = 0.08;
    const topSheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.004, 0.28),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 })
    );
    topSheet.position.set(0.01, 0.024, 0);
    docsGroup.add(folder1, folder2, topSheet);
    docsGroup.position.set(-0.28, 0.798, -1.66);
    this.scene.add(docsGroup);
    this.registerInteractive(
      'documents',
      'Office Policy Documents',
      docsGroup,
      [-0.28, 1.25, -1.18],
      [-0.28, 0.82, -1.66]
    );

    const usbGroup = new THREE.Group();
    const usbBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.012, 0.06),
      new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.5, roughness: 0.3 })
    );
    const usbTip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.02), silverMat);
    usbTip.position.z = 0.04;
    const usbLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 2 })
    );
    usbLed.position.set(0, 0.008, -0.015);
    this.blinkingLeds.push({ mesh: usbLed, speed: 3.5, phase: 1.2 });
    usbGroup.add(usbBody, usbTip, usbLed);
    usbGroup.position.set(-1.68, 0.8, -1.46);
    usbGroup.rotation.y = 0.6;
    this.scene.add(usbGroup);
    this.registerInteractive(
      'usbDrive',
      'USB Flash Drive (AMAN-USB-094)',
      usbGroup,
      [-1.65, 1.05, -1.12],
      [-1.68, 0.8, -1.46]
    );

    const trashGroup = new THREE.Group();
    const binMat = new THREE.MeshStandardMaterial({ color: '#27303f', metalness: 0.55, roughness: 0.5 });
    const binBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.145, 0.42, 20, 1, true), binMat);
    binBody.material.side = THREE.DoubleSide;
    binBody.position.y = 0.21;
    binBody.castShadow = true;
    const binBottom = new THREE.Mesh(new THREE.CircleGeometry(0.145, 20), binMat);
    binBottom.rotation.x = -Math.PI / 2;
    binBottom.position.y = 0.01;
    const binRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 24), steelMat);
    binRim.rotation.x = Math.PI / 2;
    binRim.position.y = 0.42;
    trashGroup.add(binBody, binBottom, binRim);

    [
      [-0.04, 0.14, 0.03, '#fef08a'],
      [0.05, 0.18, -0.04, '#f8fafc'],
      [-0.02, 0.22, -0.05, '#e2e8f0'],
      [0.04, 0.12, 0.05, '#fde68a'],
    ].forEach(([px, py, pz, col]) => {
      const crumple = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.055, 0),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
      );
      crumple.position.set(px, py, pz);
      crumple.rotation.set(px * 12, py * 14, pz * 9);
      trashGroup.add(crumple);
    });

    trashGroup.position.set(0.22, 0, -1.55);
    this.scene.add(trashGroup);
    this.registerInteractive(
      'trashcan',
      'Office Trashcan (Discarded Papers)',
      trashGroup,
      [0.25, 0.92, -0.88],
      [0.22, 0.26, -1.55]
    );

    const cabGroup = new THREE.Group();
    const cabMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.38 });
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.24, 0.62), cabMat);
    cabBody.position.y = 0.62;
    cabBody.castShadow = true;
    cabBody.receiveShadow = true;
    cabGroup.add(cabBody);

    [0.24, 0.62, 1.0].forEach((dy) => {
      const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.33, 0.03), steelMat);
      drawer.position.set(0, dy, 0.31);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.03), silverMat);
      pull.position.set(0, dy + 0.04, 0.335);
      cabGroup.add(drawer, pull);
    });
    cabGroup.position.set(-2.75, 0, -2.25);
    this.scene.add(cabGroup);
    this.registerInteractive(
      'filingCabinet',
      'Steel Filing Cabinet',
      cabGroup,
      [-2.35, 1.15, -1.15],
      [-2.75, 0.72, -2.25]
    );
  }

  buildNetworkCorner() {
    const rackMetal = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.75, roughness: 0.35 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.3 });

    const rackGroup = new THREE.Group();
    const rackW = 0.82;
    const rackH = 2.05;
    const rackD = 0.78;

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.05, rackD), rackMetal);
    topPlate.position.y = rackH;
    const botPlate = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.06, rackD), rackMetal);
    botPlate.position.y = 0.03;
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(rackW, rackH, 0.04), rackMetal);
    backPanel.position.set(0, rackH / 2, -rackD / 2 + 0.02);
    rackGroup.add(topPlate, botPlate, backPanel);

    [
      [-rackW / 2 + 0.03, -rackD / 2 + 0.03],
      [rackW / 2 - 0.03, -rackD / 2 + 0.03],
      [-rackW / 2 + 0.03, rackD / 2 - 0.03],
      [rackW / 2 - 0.03, rackD / 2 - 0.03],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, rackH, 0.05), railMat);
      post.position.set(px, rackH / 2, pz);
      post.castShadow = true;
      rackGroup.add(post);
    });

    const srvTex = createRackPanelTexture('SRV-FS-01 FILE SERVER', '192.168.10.20', '#10b981', 8);
    const serverChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.34, 0.66),
      [
        rackMetal,
        rackMetal,
        rackMetal,
        rackMetal,
        new THREE.MeshStandardMaterial({ map: srvTex, roughness: 0.35, metalness: 0.5 }),
        rackMetal,
      ]
    );
    serverChassis.position.set(0, 0.36, 0);
    serverChassis.castShadow = true;
    rackGroup.add(serverChassis);

    for (let i = 0; i < 4; i++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 2.2 })
      );
      led.position.set(-0.24 + i * 0.045, 0.3, 0.338);
      rackGroup.add(led);
      this.blinkingLeds.push({ mesh: led, speed: 4 + i * 1.4, phase: i });
    }

    rackGroup.position.set(2.55, 0, -1.95);
    rackGroup.rotation.y = -0.35;
    this.scene.add(rackGroup);
    this.registerInteractive(
      'serverRack',
      'Enterprise Server Rack & SRV-FS-01',
      rackGroup,
      [1.85, 0.85, -0.75],
      [2.55, 0.6, -1.95]
    );

    const mountInRack = (localY, height, tex, ledColor, ledCount) => {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, height, 0.56),
        [
          rackMetal,
          rackMetal,
          rackMetal,
          rackMetal,
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.5 }),
          rackMetal,
        ]
      );
      box.castShadow = true;
      grp.add(box);

      for (let i = 0; i < ledCount; i++) {
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.009, 8, 8),
          new THREE.MeshStandardMaterial({ color: ledColor, emissive: ledColor, emissiveIntensity: 2.4 })
        );
        led.position.set(0.04 + i * 0.032, -height * 0.16, 0.286);
        grp.add(led);
        this.blinkingLeds.push({ mesh: led, speed: 3.0 + i * 1.1, phase: i * 0.9 });
      }

      const localPos = new THREE.Vector3(0, localY, 0.03).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.35);
      grp.position.copy(rackGroup.position).add(localPos);
      grp.rotation.y = -0.35;
      this.scene.add(grp);
      return grp;
    };

    const patchTex = createRackPanelTexture('PATCH PANEL 24P', 'CAT6-A STRUCTURED', '#94a3b8', 12);
    mountInRack(1.82, 0.12, patchTex, '#38bdf8', 3);

    const switchGroup = mountInRack(
      1.6,
      0.13,
      createRackPanelTexture('SW-CORE-01 SWITCH', '192.168.10.2 · 24P', '#38bdf8', 12),
      '#10b981',
      8
    );
    this.registerInteractive(
      'switch',
      'Enterprise Ethernet Switch (SW-CORE-01)',
      switchGroup,
      [1.82, 1.62, -0.78],
      [2.55, 1.6, -1.95]
    );

    const routerGroup = mountInRack(
      1.38,
      0.13,
      createRackPanelTexture('RTR-EDGE-01 ROUTER', '192.168.10.1 · GW', '#8b5cf6', 6),
      '#38bdf8',
      5
    );
    this.registerInteractive(
      'router',
      'Enterprise Edge Router (RTR-EDGE-01)',
      routerGroup,
      [1.82, 1.4, -0.78],
      [2.55, 1.38, -1.95]
    );

    const firewallGroup = mountInRack(
      1.12,
      0.16,
      createRackPanelTexture('FW-AMAN-01 FIREWALL', '192.168.10.254 · ACL', '#e11d48', 8),
      '#f59e0b',
      6
    );
    this.registerInteractive(
      'firewall',
      'Firewall Appliance (FW-AMAN-01)',
      firewallGroup,
      [1.82, 1.15, -0.78],
      [2.55, 1.12, -1.95]
    );

    [
      { y1: 1.82, y2: 1.6, xOff: -0.05, color: '#0284c7' },
      { y1: 1.82, y2: 1.6, xOff: 0.06, color: '#eab308' },
      { y1: 1.6, y2: 1.38, xOff: 0.14, color: '#0284c7' },
      { y1: 1.38, y2: 1.12, xOff: 0.2, color: '#f97316' },
      { y1: 1.12, y2: 0.45, xOff: 0.24, color: '#10b981' },
    ].forEach((c) => {
      const p1 = new THREE.Vector3(c.xOff, c.y1, 0.31);
      const mid = new THREE.Vector3(c.xOff + 0.09, (c.y1 + c.y2) / 2, 0.44);
      const p2 = new THREE.Vector3(c.xOff + 0.02, c.y2, 0.31);
      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 16, 0.008, 8, false),
        new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.45 })
      );
      cable.position.copy(rackGroup.position);
      cable.rotation.y = -0.35;
      this.scene.add(cable);
    });

    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.9, 0.02, -2.1),
      new THREE.Vector3(0.5, 0.02, -2.55),
      new THREE.Vector3(1.9, 0.02, -2.5),
      new THREE.Vector3(2.45, 0.2, -2.1),
    ]);
    const trunkCable = new THREE.Mesh(
      new THREE.TubeGeometry(trunkCurve, 24, 0.015, 8, false),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 })
    );
    this.scene.add(trunkCable);

    const diagGroup = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.72, 0.03),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 })
    );
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.64),
      new THREE.MeshStandardMaterial({ map: createNetworkDiagramTexture(), roughness: 0.6 })
    );
    board.position.z = 0.018;
    diagGroup.add(frame, board);
    diagGroup.position.set(1.25, 1.62, -2.81);
    this.scene.add(diagGroup);
    this.registerInteractive(
      'networkDiagram',
      'Infrastructure Network Diagram',
      diagGroup,
      [1.25, 1.62, -1.75],
      [1.25, 1.62, -2.81]
    );
  }

  setLaptopVisual(unlocked) {
    if (!this.laptopScreenMesh) return;
    const tex = createLaptopScreenTexture(unlocked);
    this.laptopScreenMesh.material.map = tex;
    this.laptopScreenMesh.material.emissiveMap = tex;
    this.laptopScreenMesh.material.needsUpdate = true;
  }

  unlockLaptopVisual() {
    this.setLaptopVisual(true);
  }

  setLightsEnabled(enabled) {
    if (this.mainDirLight) {
      gsap.to(this.mainDirLight, { intensity: enabled ? 1.15 : 0.04, duration: 0.35 });
    }
    if (this.hemiLight) {
      gsap.to(this.hemiLight, { intensity: enabled ? 0.58 : 0.14, duration: 0.35 });
    }
    if (this.networkSpot) {
      gsap.to(this.networkSpot, { intensity: enabled ? 1.15 : 0.45, duration: 0.35 });
    }
    this.ceilingPanels.forEach((panel) => {
      gsap.to(panel.material, { emissiveIntensity: enabled ? 0.55 : 0.02, duration: 0.35 });
    });
    if (this.switchLever) {
      gsap.to(this.switchLever.rotation, { z: enabled ? -0.35 : 0.35, duration: 0.18 });
    }
    if (this.switchLed) {
      this.switchLed.material.color.setHex(enabled ? 0xfacc15 : 0x334155);
      this.switchLed.material.emissive.setHex(enabled ? 0xfacc15 : 0x0f172a);
      this.switchLed.material.emissiveIntensity = enabled ? 2.2 : 0.4;
    }
  }

  setDrawerOpen(open) {
    if (!this.drawerMesh) return;
    gsap.to(this.drawerMesh.position, { z: open ? 0.24 : 0, duration: 0.45, ease: 'power2.out' });
  }

  activateExitDoor() {
    if (this.doorGlowLight) {
      gsap.to(this.doorGlowLight, { intensity: 1.6, duration: 0.8 });
    }
    if (this.doorBadgeLed) {
      this.doorBadgeLed.material.color.setHex(0x10b981);
      this.doorBadgeLed.material.emissive.setHex(0x10b981);
    }
  }

  openExitDoorAnimation(onDone) {
    if (!this.doorPivot) {
      onDone?.();
      return;
    }
    gsap.to(this.doorPivot.rotation, {
      y: -1.35,
      duration: 1.0,
      ease: 'power2.inOut',
      onComplete: () => onDone?.(),
    });
  }

  highlightNetworkCorner() {
    if (!this.networkSpot) return;
    gsap.to(this.networkSpot, {
      intensity: 3.4,
      duration: 0.6,
      yoyo: true,
      repeat: 3,
      ease: 'sine.inOut',
    });
  }

  applyCameraFromPlayer() {
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  resetPlayerPosition() {
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.camera.rotation);
    this.playerPos.copy(START_POS);
    this.yaw = START_YAW;
    this.pitch = START_PITCH;
    this.isFocusedOnObject = false;
    this.isLocked = false;
    this.keys.clear();
    this.setDrawerOpen(false);
    if (this.doorPivot) this.doorPivot.rotation.y = 0;
    if (this.doorGlowLight) this.doorGlowLight.intensity = 0;
    if (this.doorBadgeLed) {
      this.doorBadgeLed.material.color.setHex(0xe11d48);
      this.doorBadgeLed.material.emissive.setHex(0xe11d48);
    }
    this.applyCameraFromPlayer();
  }

  shortestAngleTarget(current, target) {
    const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
    return current + diff;
  }

  focusObject(id) {
    const view = this.cameraTargets.get(id);
    if (!view) return;
    this.isFocusedOnObject = true;
    this.exitPointerLock();

    const lookMatrix = new THREE.Matrix4().lookAt(view.position, view.target, new THREE.Vector3(0, 1, 0));
    const targetEuler = new THREE.Euler().setFromRotationMatrix(lookMatrix, 'YXZ');

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.camera.rotation);

    gsap.to(this.camera.position, {
      x: view.position.x,
      y: view.position.y,
      z: view.position.z,
      duration: 0.75,
      ease: 'power3.out',
    });
    gsap.to(this.camera.rotation, {
      x: targetEuler.x,
      y: this.shortestAngleTarget(this.camera.rotation.y, targetEuler.y),
      z: 0,
      duration: 0.75,
      ease: 'power3.out',
    });
  }

  resetCamera() {
    this.isFocusedOnObject = false;
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.camera.rotation);

    gsap.to(this.camera.position, {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      duration: 0.65,
      ease: 'power3.out',
    });
    gsap.to(this.camera.rotation, {
      x: this.pitch,
      y: this.shortestAngleTarget(this.camera.rotation.y, this.yaw),
      z: 0,
      duration: 0.65,
      ease: 'power3.out',
    });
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
            mat.emissiveIntensity = Math.min(2.6, mat.userData.origEmissiveIntensity + 0.35);
          }
        } else {
          mat.emissive.setHex(mat.userData.origEmissive);
          mat.emissiveIntensity = mat.userData.origEmissiveIntensity;
        }
      });
    });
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

    // Camera looks down -Z at yaw = 0
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const dx = (-sinY * forward + cosY * strafe) * WALK_SPEED * dt;
    const dz = (-cosY * forward - sinY * strafe) * WALK_SPEED * dt;

    const nextX = THREE.MathUtils.clamp(this.playerPos.x + dx, -3.3, 3.3);
    if (!this.hitsCollider(nextX, this.playerPos.z)) {
      this.playerPos.x = nextX;
    }

    const nextZ = THREE.MathUtils.clamp(this.playerPos.z + dz, -2.55, 2.75);
    if (!this.hitsCollider(this.playerPos.x, nextZ)) {
      this.playerPos.z = nextZ;
    }

    this.applyCameraFromPlayer();
  }

  hitsCollider(x, z) {
    const pad = 0.22;
    return COLLIDERS.some(
      (c) => x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad
    );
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

  bindEvents() {
    const dom = this.renderer.domElement;

    this._onPointerMove = (e) => {
      if (this.isLocked) {
        this.setHoveredHighlight(null);
        this.onHover(null, e);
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

      const hits = this.raycastInteract(e.clientX, e.clientY);
      if (hits.length > 0) {
        const hit = hits[0].object;
        const id = hit.userData.interactiveId;
        const label = hit.userData.label;
        this.setHoveredHighlight(id);
        this.container.classList.add('hovering');
        this.onHover({ id, label }, e);
      } else {
        this.setHoveredHighlight(null);
        this.container.classList.remove('hovering');
        this.onHover(null, e);
      }
    };

    this._onPointerDown = (e) => {
      if (e.button !== 0 || this.isLocked) return;
      this.isDragging = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastDragPos = { x: e.clientX, y: e.clientY };
    };

    this._onPointerUp = (e) => {
      const wasDragging = this.isDragging;
      this.isDragging = false;
      if (!wasDragging || this.isLocked) return;

      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (!this.isPointerLocked && dist > 6) return;

      const hits = this.raycastInteract(e.clientX, e.clientY);
      if (hits.length > 0) {
        const id = hits[0].object.userData.interactiveId;
        if (id === 'lightSwitch') {
          this.onToggleElectricity?.();
          return;
        }
        if (id) {
          this.focusObject(id);
          this.onSelect(id);
        }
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
        if (this.hoveredId === 'lightSwitch') {
          this.onToggleElectricity?.();
        } else {
          this.focusObject(this.hoveredId);
          this.onSelect(this.hoveredId);
        }
        return;
      }
      this.keys.add(e.code);
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth;
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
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
    if (this.emergencyLight) {
      this.emergencyLight.intensity = 0.4 + 0.3 * Math.sin(t * 2.4);
    }

    this.renderer.render(this.scene, this.camera);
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
