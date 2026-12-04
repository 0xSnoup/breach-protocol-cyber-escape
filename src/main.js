import './style.css';
import { BreachScene } from './scene/BreachScene.js';
import { OverlayManager } from './ui/OverlayManager.js';
import { formatTimeMMSS } from './utils/crypto.js';
import { sfx } from './utils/sound.js';
import { ROOM3_DATA } from './data/missionData.js';

const STORAGE_KEY = 'aman_breach_protocol_audit_v1';

const state = {
  started: false,
  roomUnlocked: 1, // 1 = Finance, 2 = IT Dept, 3 = Server Room
  r1PcUnlocked: false,
  r2PcUnlocked: false,
  exitUnlocked: false,
  secondsRemaining: 15 * 60,
  hintsUsed: 0,
  clues: [],
  auditCompleted: localStorage.getItem(STORAGE_KEY) === 'secured',
  timerHandle: null,
};

const briefingOverlay = document.getElementById('briefing-overlay');
const startMissionBtn = document.getElementById('start-mission-btn');
const gameHud = document.getElementById('game-hud');

const sceneContainer = document.getElementById('scene-container');
const fpsCrosshair = document.getElementById('fps-crosshair');
const hoverTooltip = document.getElementById('hover-tooltip');
const hoverTooltipText = document.getElementById('hover-tooltip-text');

const timerEl = document.getElementById('mission-timer');
const promptBanner = document.getElementById('current-prompt-banner');
const patch3dDock = document.getElementById('patch-3d-dock');
const toastContainer = document.getElementById('toast-container');

const openHintBtn = document.getElementById('open-hint-btn');
const modalCloseBtn = document.getElementById('modal-close-btn');

const breachScene = new BreachScene(sceneContainer, {
  onHover: (hit, event) => {
    if (!state.started || overlay.isOpen) {
      hoverTooltip.classList.add('hidden');
      return;
    }
    if (hit) {
      hoverTooltipText.textContent = hit.label;
      if (breachScene.isPointerLocked) {
        hoverTooltip.style.left = `${window.innerWidth / 2}px`;
        hoverTooltip.style.top = `${window.innerHeight / 2}px`;
      } else {
        hoverTooltip.style.left = `${event.clientX}px`;
        hoverTooltip.style.top = `${event.clientY}px`;
      }
      hoverTooltip.classList.remove('hidden');
    } else {
      hoverTooltip.classList.add('hidden');
    }
  },
  onSelect: (id) => {
    if (!state.started) return;
    if (id === '__lamp_on' || id === '__lamp_off') {
      sfx.click();
      return;
    }
    activateObjectInspection(id, false);
  },
  onToggleRoomLight: (roomNum) => {
    if (!state.started) return;
    breachScene.toggleRoomLight(roomNum);
    sfx.click();
  },
  onPointerLockChange: (locked) => {
    fpsCrosshair.classList.toggle('hidden', !locked);
  },
  onPatchChange: (patchState, msg) => {
    if (patchState.solved) {
      sfx.success();
      overlay.r3CableFixed = true;
      if (overlay.isR3AllFixed()) {
        breachScene.setRackUnitStatus('r3_router', true);
        breachScene.setRoom3Contained(true);
      }
      showToast(`Patch cable fixed — Fragment: ${ROOM3_DATA.fragments.cable}`, 'success');
    } else {
      sfx.click();
      overlay.r3CableFixed = false;
      breachScene.setRackUnitStatus('r3_router', false);
      breachScene.setRoom3Contained(false);
      if (msg) showToast(msg, 'info');
    }
    if (breachScene.inPatchMode) renderPatch3dDock(msg);
  },
});

function activateObjectInspection(id, shouldFocusCamera = true) {
  sfx.click();
  hoverTooltip.classList.add('hidden');
  breachScene.setDrawerOpen('r1_drawer', id === 'r1_drawer');
  breachScene.setDrawerOpen('r2_cabinet', id === 'r2_cabinet');
  if (shouldFocusCamera) breachScene.focusObject(id);

  if (id === 'r3_patch') {
    overlay.close();
    breachScene.inPatchMode = true;
    breachScene.isLocked = false;
    gameHud.classList.add('hidden');
    renderPatch3dDock('Click RJ45 ports directly on the 3D rack (or below) to unplug the red bypass cable.');
    return;
  }

  breachScene.inPatchMode = false;
  patch3dDock.classList.add('hidden');
  breachScene.isLocked = true;
  if (state.started) gameHud.classList.remove('hidden');
  overlay.openObject(id, state);
}

function renderPatch3dDock(statusMsg = '') {
  const ps = breachScene.getPatchState();
  const heldName = ps.heldCableIdx !== null ? `Cable #${ps.heldCableIdx + 1}` : 'None';
  const portsOrder = ['PATCH_A', 'SW_IN', 'SW_OUT', 'FW_IN', 'FW_OUT', 'RTR_IN', 'RTR_BYPASS'];

  patch3dDock.classList.remove('hidden');
  patch3dDock.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div>
        <strong style="font-size:12px;color:#f8fafc;">RACK CABLING (WHITE = VALID · RED = BYPASS)</strong>
        <span style="font-size:11px;color:#94a3b8;margin-left:8px;font-family:var(--font-mono);">Holding: ${heldName}</span>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" id="patch-view-diagram" class="btn-secondary btn-sm">Wall Diagram</button>
        <button type="button" id="patch-reset-btn" class="btn-secondary btn-sm">Reset</button>
        <button type="button" id="patch-exit-btn" class="btn-primary btn-sm">Done [ESC]</button>
      </div>
    </div>
    <div class="patch-links-row">
      <span class="subtask-pill ${ps.link1 ? 'done' : 'warn'}">${ps.link1 ? '✓' : '✕'} PATCH-A ↔ SW-IN</span>
      <span class="subtask-pill ${ps.link2 ? 'done' : 'warn'}">${ps.link2 ? '✓' : '✕'} SW-OUT ↔ FW-IN</span>
      <span class="subtask-pill ${ps.link3 ? 'done' : 'warn'}">${ps.link3 ? '✓' : '✕'} FW-OUT ↔ RTR-IN</span>
      <span class="subtask-pill ${ps.bypassClear ? 'done' : 'warn'}">${ps.bypassClear ? '✓' : '✕'} BYPASS UNPLUGGED</span>
      ${
        ps.solved
          ? `<span class="subtask-pill done" style="font-weight:700;">FRAG: ${ROOM3_DATA.fragments.cable}</span>`
          : ''
      }
    </div>
    <div class="patch-links-row" style="justify-content:space-between;">
      <div style="display:flex;flex-wrap:wrap;gap:5px;">
        ${portsOrder
          .map((pid) => {
            const conn = ps.connections.find((c) => c.a === pid || c.b === pid);
            const isHeld =
              ps.heldCableIdx !== null &&
              (ps.connections[ps.heldCableIdx].a === pid || ps.connections[ps.heldCableIdx].b === pid);
            return `<button type="button" class="hotspot-pill ${isHeld ? 'recommended' : ''}" data-pport="${pid}">${pid.replace('_', '-')} ${
              conn ? '●' : '○'
            }</button>`;
          })
          .join('')}
      </div>
      <span style="font-size:11px;color:#94a3b8;">${statusMsg || 'Click RJ45 ports in 3D or here.'}</span>
    </div>
  `;

  patch3dDock.querySelectorAll('[data-pport]').forEach((btn) => {
    btn.addEventListener('click', () => breachScene.handlePatchPortClick(btn.dataset.pport));
  });
  patch3dDock.querySelector('#patch-view-diagram').addEventListener('click', () => activateObjectInspection('r3_diagram', true));
  patch3dDock.querySelector('#patch-reset-btn').addEventListener('click', () => {
    sfx.click();
    breachScene.resetPatchCables();
    overlay.r3CableFixed = false;
    renderPatch3dDock('Cables reset.');
  });
  patch3dDock.querySelector('#patch-exit-btn').addEventListener('click', () => exitInspection());
}

const overlay = new OverlayManager({
  onClueDiscovered: (clue) => {
    if (!state.clues.includes(clue)) state.clues.push(clue);
  },
  onR3UnitFixed: (unitKey, ok) => {
    breachScene.setRackUnitStatus(unitKey, ok);
    if (overlay.isR3AllFixed()) {
      breachScene.setRackUnitStatus('r3_router', true);
      breachScene.setRoom3Contained(true);
    }
  },
  onUnlockSafe: () => breachScene.setSafeOpen(true),
  onSwitchTarget: (targetId) => activateObjectInspection(targetId, true),
  onRequestClose: () => exitInspection(),
  onUnlockR1Pc: () => {
    state.r1PcUnlocked = true;
    breachScene.unlockPcVisual(1, true);
    showToast('Windows PC unlocked.', 'success');
    overlay.openObject('r1_pc', state);
  },
  onUnlockR2Pc: () => {
    state.r2PcUnlocked = true;
    breachScene.unlockPcVisual(2, true);
    showToast('Kali desktop unlocked.', 'success');
    overlay.openObject('r2_pc', state);
  },
  onUnlockRoomDoor: (doorNum) => {
    const nextRoom = doorNum + 1;
    state.roomUnlocked = Math.max(state.roomUnlocked, nextRoom);
    breachScene.unlockAndOpenDoor(`door${doorNum}`);
    exitInspection();
    updateHud();
    showToast(`Door ${doorNum} unlocked.`, 'success');
  },
  onSolveRoom3: () => {
    state.exitUnlocked = true;
    breachScene.lightUpExitDoor();
    updateHud();
    showToast('Exit Door unlocked.', 'success');
    overlay.openObject('r3_server', state);
  },
  onOpenExitDoor: () => {
    clearInterval(state.timerHandle);
    breachScene.movementEnabled = false;
    overlay.close();
    breachScene.openExitDoor(() => overlay.showMissionComplete(state));
  },
  onHintUsed: () => {
    state.hintsUsed += 1;
  },
  onMissionCompleted: () => {
    state.auditCompleted = true;
    localStorage.setItem(STORAGE_KEY, 'secured');
  },
  onReplay: () => resetMissionState({ autoStart: true }),
  onCancelToHome: () => resetMissionState({ autoStart: false }),
});

function resetMissionState({ autoStart = false } = {}) {
  clearInterval(state.timerHandle);
  breachScene.exitPointerLock();
  overlay.close();
  patch3dDock.classList.add('hidden');
  overlay.storyOverlay.classList.add('hidden');
  overlay.resetUiState();

  state.roomUnlocked = 1;
  state.r1PcUnlocked = false;
  state.r2PcUnlocked = false;
  state.exitUnlocked = false;
  state.secondsRemaining = 15 * 60;
  state.hintsUsed = 0;
  state.clues = [];

  breachScene.resetAll();
  timerEl.textContent = formatTimeMMSS(state.secondsRemaining);
  timerEl.classList.remove('urgent');
  updateHud();

  if (autoStart) {
    state.started = true;
    breachScene.movementEnabled = true;
    briefingOverlay.classList.add('hidden');
    gameHud.classList.remove('hidden');
    startCountdown();
  } else {
    state.started = false;
    breachScene.movementEnabled = false;
    briefingOverlay.classList.remove('hidden');
    gameHud.classList.add('hidden');
  }
}

startMissionBtn.addEventListener('click', () => {
  sfx.success();
  state.started = true;
  breachScene.movementEnabled = true;
  briefingOverlay.classList.add('hidden');
  gameHud.classList.remove('hidden');
  breachScene.resetCamera();
  startCountdown();
  updateHud();
});

function startCountdown() {
  clearInterval(state.timerHandle);
  state.timerHandle = setInterval(() => {
    state.secondsRemaining -= 1;
    timerEl.textContent = formatTimeMMSS(state.secondsRemaining);
    if (state.secondsRemaining <= 120) timerEl.classList.add('urgent');
    if (state.secondsRemaining <= 0) {
      clearInterval(state.timerHandle);
      breachScene.exitPointerLock();
      breachScene.movementEnabled = false;
      overlay.showTimeExpired();
    }
  }, 1000);
}

function exitInspection() {
  if (overlay.isOpen) {
    sfx.click();
    overlay.close();
  }
  if (breachScene.inPatchMode) {
    sfx.click();
    breachScene.inPatchMode = false;
    patch3dDock.classList.add('hidden');
    if (state.started) gameHud.classList.remove('hidden');
  }
  breachScene.setDrawerOpen('r1_drawer', false);
  breachScene.setDrawerOpen('r2_cabinet', false);
  breachScene.isLocked = false;
  breachScene.resetCamera();
}

modalCloseBtn.addEventListener('click', exitInspection);

openHintBtn.addEventListener('click', () => {
  sfx.click();
  breachScene.exitPointerLock();
  overlay.showHintModal(state.roomUnlocked);
});

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.key === 'Escape' && state.started) {
    if (!overlay.storyOverlay.classList.contains('hidden')) {
      overlay.storyOverlay.classList.add('hidden');
      return;
    }
    exitInspection();
  }
  if ((e.key === 'l' || e.key === 'L') && state.started && !overlay.isOpen) {
    breachScene.togglePointerLock();
  }
});

function updateHud() {
  [1, 2, 3].forEach((n) => {
    const prog = document.getElementById(`prog-${n}`);
    const obj = document.getElementById(`obj-${n}`);
    prog.classList.remove('active', 'done');
    obj.classList.remove('active', 'done');
    if (state.roomUnlocked > n || (n === 3 && state.exitUnlocked)) {
      prog.classList.add('done');
      obj.classList.add('done');
    } else if (state.roomUnlocked === n) {
      prog.classList.add('active');
      obj.classList.add('active');
    }
  });

  if (state.roomUnlocked === 1) {
    promptBanner.textContent = 'Inspect the Finance desk, unlock the Windows PC, and find the Door 1 code.';
  } else if (state.roomUnlocked === 2) {
    promptBanner.textContent = 'Analyze internal tools on the Linux workstation and trace SSH logs for Door 2.';
  } else if (!state.exitUnlocked) {
    promptBanner.textContent = 'Fix the misrouted red rack cable, configure the firewall rule, and unlock the vault.';
  } else {
    promptBanner.textContent = 'Walk to the Exit Door and open it to complete the escape.';
  }
}

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type === 'success' ? 'toast-success' : type === 'alert' ? 'toast-alert' : ''}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}
