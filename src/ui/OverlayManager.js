import {
  ANSWER_HASHES,
  FINAL_FLAG,
  ROOM1_DATA,
  ROOM2_DATA,
  ROOM3_DATA,
  ROOM_HINTS,
  caesarShift,
} from '../data/missionData.js';
import { calculateScore, formatTimeMMSS, verifyHashedAnswer } from '../utils/crypto.js';
import { sfx } from '../utils/sound.js';
import { LinuxTerminal } from '../utils/linuxShell.js';

export class OverlayManager {
  constructor(callbacks) {
    this.cb = callbacks;
    this.overlay = document.getElementById('inspection-overlay');
    this.categoryEl = document.getElementById('modal-category');
    this.titleEl = document.getElementById('modal-title');
    this.bodyEl = document.getElementById('modal-body');
    this.storyOverlay = document.getElementById('story-overlay');
    this.storyCard = document.getElementById('story-card');

    this.winApp = 'creds'; // 'creds' | 'memo' | 'scratch' | 'browser' | 'explorer' | 'recycle' | null
    this.winMaximized = false;
    this.winStartOpen = false;
    this.winScratchText = '';
    this.portalLoggedIn = false;
    this.portalEmpId = 104;
    this.phoneTab = 'rot'; // 'rot' | 'notes'
    this.phoneRotInput = '';
    this.phoneRotShift = 13;
    this.phoneRotMode = 'decrypt'; // 'decrypt' | 'encrypt'
    this.phoneQuickNotes =
      '[SMS · IT-Ops · 21:55]\ne.kamel: Rotated your Win11 backup key by +7 Caesar shift before lockdown.\n\n[CipherNote Scratchpad]\nPaste encoded text, set ROT shift, then copy output.';
    this.r1SafeUnlocked = false;
    this.selectedCctvIdx = 2;
    this.gameClipboard = '';
    this.linuxTab = 'terminal'; // 'terminal' | 're' | 'org' | 'files' | 'notes'
    this.reLoaded = false;
    this.reView = 'c'; // 'c' | 'strings' | 'asm'
    this.orgUnlocked = false;
    this.diagramZoomed = false;
    this.mirroredPort = null;
    this.r3CableFixed = false;
    this.r3FirewallFixed = false;
    this.fwDraft = { src: 'ANY', dst: '0.0.0.0/0', port: '443', action: 'ALLOW' };

    this.linuxTerm = new LinuxTerminal((clue) => this.cb.onClueDiscovered(clue));
    this.termHistory = [
      'Kali GNU/Linux Rolling (it-lin-02) · tty1',
      'Type "help" for available tools.',
    ];
    this.cmdHistory = [];
    this.cmdHistIdx = -1;
    this.isOpen = false;

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.cb.onRequestClose?.();
    });

    // Keep in-game clipboard synced whenever player uses native Ctrl+C / Copy in UI
    this.bodyEl.addEventListener('copy', () => {
      const text = this.getWindowSelectionText();
      if (text) this.gameClipboard = text;
    });
    this.bodyEl.addEventListener('cut', () => {
      const text = this.getWindowSelectionText();
      if (text) this.gameClipboard = text;
    });
  }

  resetUiState() {
    this.winApp = 'creds';
    this.winMaximized = false;
    this.winStartOpen = false;
    this.winScratchText = '';
    this.portalLoggedIn = false;
    this.portalEmpId = 104;
    this.phoneTab = 'rot';
    this.phoneRotInput = '';
    this.phoneRotShift = 13;
    this.phoneRotMode = 'decrypt';
    this.phoneQuickNotes =
      '[SMS · IT-Ops · 21:55]\ne.kamel: Rotated your Win11 backup key by +7 Caesar shift before lockdown.\n\n[CipherNote Scratchpad]\nPaste encoded text, set ROT shift, then copy output.';
    this.r1SafeUnlocked = false;
    this.selectedCctvIdx = 2;
    this.gameClipboard = '';
    this.linuxTab = 'terminal';
    this.reLoaded = false;
    this.reView = 'c';
    this.orgUnlocked = false;
    this.diagramZoomed = false;
    this.mirroredPort = null;
    this.r3CableFixed = false;
    this.r3FirewallFixed = false;
    this.fwDraft = { src: 'ANY', dst: '0.0.0.0/0', port: '443', action: 'ALLOW' };
    this.linuxTerm = new LinuxTerminal((clue) => this.cb.onClueDiscovered(clue));
    this.termHistory = [
      'Kali GNU/Linux Rolling (it-lin-02) · tty1',
      'Type "help" for available tools.',
    ];
    this.cmdHistory = [];
    this.cmdHistIdx = -1;
  }

  getWindowSelectionText() {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') &&
      typeof active.selectionStart === 'number' &&
      active.selectionStart !== active.selectionEnd
    ) {
      return active.value.slice(active.selectionStart, active.selectionEnd);
    }
    return window.getSelection?.()?.toString() || '';
  }

  async writeClipboard(text) {
    const val = String(text ?? '');
    if (!val) return false;
    this.gameClipboard = val;
    try {
      await navigator.clipboard?.writeText?.(val);
    } catch {
      // Headless or non-HTTPS fallback already covered by this.gameClipboard
    }
    return true;
  }

  async readClipboard() {
    try {
      const sys = await navigator.clipboard?.readText?.();
      if (sys) {
        this.gameClipboard = sys;
        return sys;
      }
    } catch {
      // Fallback to synced in-game clipboard
    }
    return this.gameClipboard || '';
  }

  async copyFromElement(el, feedbackEl) {
    const selected = this.getWindowSelectionText();
    const raw = selected || el?.value || el?.textContent || '';
    if (!raw) return false;
    await this.writeClipboard(raw);
    sfx.click();
    if (feedbackEl) {
      feedbackEl.textContent = selected ? `Copied selection (${raw.length} chars)` : `Copied: ${raw.slice(0, 28)}`;
    }
    return true;
  }

  async pasteIntoElement(el, feedbackEl) {
    const text = await this.readClipboard();
    if (!text || !el) {
      if (feedbackEl && !text) feedbackEl.textContent = 'Clipboard empty — copy text first.';
      return '';
    }
    if (typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      el.value = el.value.slice(0, start) + text + el.value.slice(end);
      el.selectionStart = el.selectionEnd = start + text.length;
    } else {
      el.value = text;
    }
    el.focus();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    sfx.click();
    if (feedbackEl) feedbackEl.textContent = `Pasted (${text.length} chars)`;
    return text;
  }

  openObject(id, state) {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    sfx.focus();

    const map = {
      r1_trash: () => this.renderR1Trash(),
      r1_drawer: () => this.renderR1Drawer(),
      r1_phone: () => this.renderR1Phone(),
      r1_moneyCounter: () => this.renderR1MoneyCounter(),
      r1_safe: () => this.renderR1Safe(),
      r1_pc: () => this.renderR1Pc(state),
      door1: () => this.renderRoomDoor(1, state),
      r2_cctv: () => this.renderR2Cctv(),
      r2_whiteboard: () => this.renderR2Whiteboard(),
      r2_cabinet: () => this.renderR2Cabinet(),
      r2_pc: () => this.renderR2Pc(state),
      door2: () => this.renderRoomDoor(2, state),
      r3_diagram: () => this.renderR3Diagram(),
      r3_switch: () => this.renderR3Switch(),
      r3_router: () => this.renderR3Router(),
      r3_firewall: () => this.renderR3Firewall(),
      r3_server: () => this.renderR3Server(state),
      exitDoor: () => this.renderExitDoor(state),
    };
    map[id]?.();
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    this.bodyEl.innerHTML = '';
  }

  setHeader(cat, title) {
    this.categoryEl.textContent = cat;
    this.titleEl.textContent = title;
  }

  // ==================== ROOM 1: FINANCE OFFICE ====================
  renderR1MoneyCounter() {
    this.setHeader('ROOM 1 · FINANCE OFFICE', 'Carnation CR7 — Mixed-Denomination Bill Counter');
    this.cb.onClueDiscovered('CR7 Batch Receipt: Safe PIN 4820');
    this.bodyEl.innerHTML = `
      <div class="modal-callout">
        <strong>Device Status:</strong> Standby · Last Batch Total: <code>$124,800.00 (Mixed EUR/USD)</code><br>
        <strong>Operator:</strong> <code>e.kamel</code> · Receipt Tape Stamp: <code>BATCH PIN #4820 (Petty Vault Lock)</code>
      </div>
      <div class="answer-row" style="justify-content:flex-end;">
        <button type="button" id="go-r1-safe" class="btn-primary btn-sm">Inspect Vault Safe →</button>
      </div>
    `;
    this.bodyEl.querySelector('#go-r1-safe').addEventListener('click', () => this.cb.onSwitchTarget('r1_safe'));
  }

  renderR1Safe() {
    this.setHeader('ROOM 1 · FINANCE OFFICE', 'Electronic Keypad Safe — Petty Cash Vault');
    if (this.r1SafeUnlocked) {
      this.bodyEl.innerHTML = `
        <div class="feedback-msg ok">SAFE UNLOCKED · Steel bolts retracted. Audit Backup Card retrieved:</div>
        <div class="code-block" id="safe-audit-card">${escapeHtml(ROOM1_DATA.safeAuditNote)}</div>
        <div class="answer-row" style="justify-content:flex-end;">
          <button type="button" id="copy-safe-url" class="btn-secondary btn-sm">Copy Portal URL</button>
          <button type="button" id="go-r1-pc" class="btn-primary btn-sm">Go to Windows PC →</button>
        </div>
      `;
      this.bodyEl.querySelector('#copy-safe-url').addEventListener('click', async () => {
        await this.writeClipboard('http://finance.corp.local/ledger');
        sfx.click();
        this.bodyEl.querySelector('#copy-safe-url').textContent = 'Copied URL';
      });
      this.bodyEl.querySelector('#go-r1-pc').addEventListener('click', () => this.cb.onSwitchTarget('r1_pc'));
      return;
    }

    this.bodyEl.innerHTML = `
      <div class="modal-callout">
        <strong>Electronic Keypad:</strong> Armed (4-Digit Audit Batch PIN required).<br>
        Hint: Check the printed batch receipt on the <strong>Carnation CR7 Money Counter</strong>.
      </div>
      <form id="r1-safe-form" class="answer-box">
        <label for="r1-safe-pin-in" style="font-size:12px;font-weight:600;">Enter 4-Digit Safe PIN</label>
        <div class="answer-row">
          <input id="r1-safe-pin-in" class="text-input" type="text" maxlength="6" placeholder="e.g. 0000" autocomplete="off" />
          <button type="submit" class="btn-primary">Unlock Safe</button>
        </div>
        <div id="r1-safe-fb" class="feedback-msg hidden"></div>
      </form>
    `;
    const form = this.bodyEl.querySelector('#r1-safe-form');
    const pinIn = this.bodyEl.querySelector('#r1-safe-pin-in');
    const fb = this.bodyEl.querySelector('#r1-safe-fb');
    pinIn.focus();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      fb.classList.remove('hidden', 'err', 'ok');
      if (pinIn.value.trim() === ROOM1_DATA.safePin) {
        sfx.success();
        this.r1SafeUnlocked = true;
        this.cb.onUnlockSafe?.();
        this.cb.onClueDiscovered('Safe Unlocked: Portal http://finance.corp.local/ledger');
        this.renderR1Safe();
      } else {
        sfx.error();
        fb.classList.add('err');
        fb.textContent = 'INVALID PIN — Inspect the Carnation CR7 Money Counter receipt on the conference table.';
      }
    });
  }

  renderR1Trash() {
    this.setHeader('ROOM 1 · FINANCE OFFICE', 'Trashcan — Discarded Note');
    this.cb.onClueDiscovered('R1 Cipher Hint: Caesar ROT-7 (+7)');
    this.bodyEl.innerHTML = `
      <div class="paper-preview">${escapeHtml(ROOM1_DATA.trashNote).replace(/\n/g, '<br>')}</div>
      <div class="answer-row" style="justify-content:flex-end;flex-wrap:wrap;gap:8px;">
        <button type="button" id="go-r1-drawer" class="btn-secondary btn-sm">Check Desk Drawer →</button>
        <button type="button" id="go-r1-phone" class="btn-primary btn-sm">Open Smartphone ROT Tool →</button>
      </div>
    `;
    this.bodyEl.querySelector('#go-r1-drawer').addEventListener('click', () => this.cb.onSwitchTarget('r1_drawer'));
    this.bodyEl.querySelector('#go-r1-phone').addEventListener('click', () => this.cb.onSwitchTarget('r1_phone'));
  }

  renderR1Drawer() {
    this.setHeader('ROOM 1 · FINANCE OFFICE', 'Desk Drawer — Encoded Login Slip');
    this.cb.onClueDiscovered('R1 Ciphertext (ROT-7): Lzjyvd2026!');
    this.bodyEl.innerHTML = `
      <div class="paper-preview" id="r1-drawer-note">${escapeHtml(ROOM1_DATA.drawerNote).replace(/\n/g, '<br>')}</div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <span style="font-size:12px;color:var(--muted);">Ciphertext:</span>
        <input id="drawer-cipher-in" class="text-input" style="max-width:190px;font-family:var(--font-mono);padding:6px 10px;" value="${escapeHtml(ROOM1_DATA.drawerCipher)}" readonly />
        <button type="button" id="copy-drawer-cipher" class="btn-secondary btn-sm">Copy Ciphertext</button>
        <span id="drawer-copy-fb" class="clip-pill">${this.gameClipboard ? `Clipboard: ${escapeHtml(this.gameClipboard.slice(0, 22))}` : 'Clipboard: Empty'}</span>
      </div>
      <div class="answer-row" style="justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:10px;">
        <button type="button" id="go-r1-trash" class="btn-secondary btn-sm">Check Trashcan →</button>
        <button type="button" id="go-r1-phone" class="btn-primary btn-sm">Open Smartphone ROT Tool →</button>
        <button type="button" id="go-r1-pc" class="btn-secondary btn-sm">Go to Windows PC →</button>
      </div>
    `;
    const cInput = this.bodyEl.querySelector('#drawer-cipher-in');
    const fb = this.bodyEl.querySelector('#drawer-copy-fb');
    cInput.addEventListener('click', () => cInput.select());
    this.bodyEl.querySelector('#copy-drawer-cipher').addEventListener('click', async () => {
      await this.writeClipboard(ROOM1_DATA.drawerCipher);
      sfx.click();
      fb.textContent = `Copied: ${ROOM1_DATA.drawerCipher}`;
    });
    this.bodyEl.querySelector('#go-r1-trash').addEventListener('click', () => this.cb.onSwitchTarget('r1_trash'));
    this.bodyEl.querySelector('#go-r1-phone').addEventListener('click', () => this.cb.onSwitchTarget('r1_phone'));
    this.bodyEl.querySelector('#go-r1-pc').addEventListener('click', () => this.cb.onSwitchTarget('r1_pc'));
  }

  _computePhoneRotOutput() {
    if (!this.phoneRotInput) return '';
    const delta = this.phoneRotMode === 'decrypt' ? -this.phoneRotShift : this.phoneRotShift;
    return caesarShift(this.phoneRotInput, delta);
  }

  renderR1Phone() {
    this.setHeader('ROOM 1 · DESK SMARTPHONE', 'CipherNote — Mobile ROT-N Utility');
    const decoded = this._computePhoneRotOutput();

    this.bodyEl.innerHTML = `
      <div class="phone-shell-wrap">
        <div class="phone-frame">
          <div class="phone-statusbar">
            <span>Nexora 5G</span>
            <div class="phone-notch"></div>
            <span>22:18 · 84%</span>
          </div>

          <div class="phone-app-header">
            <div>
              <div style="font-size:13px;font-weight:700;color:#f8fafc;">CipherNote Utility</div>
              <div style="font-size:11px;color:#94a3b8;">Caesar ROT-N Shift &amp; Clipboard</div>
            </div>
            <span id="phone-clip-pill" class="clip-pill" style="max-width:145px;">
              ${this.gameClipboard ? `Clip: ${escapeHtml(this.gameClipboard.slice(0, 14))}` : 'Clip: Empty'}
            </span>
          </div>

          <div class="phone-tabs">
            <button type="button" class="phone-tab-btn ${this.phoneTab === 'rot' ? 'active' : ''}" data-ptab="rot">ROT-N Tool</button>
            <button type="button" class="phone-tab-btn ${this.phoneTab === 'notes' ? 'active' : ''}" data-ptab="notes">Quick Notes</button>
          </div>

          ${
            this.phoneTab === 'rot'
              ? `
            <div class="phone-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <label for="phone-rot-in" style="font-size:11px;color:#94a3b8;font-weight:600;">INPUT / CIPHERTEXT</label>
                <div style="display:flex;gap:6px;">
                  <button type="button" id="phone-paste-btn" class="btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;">Paste</button>
                  <button type="button" id="phone-clear-btn" class="btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;">Clear</button>
                </div>
              </div>
              <textarea id="phone-rot-in" class="phone-textarea" placeholder="Paste ciphertext or text to shift...">${escapeHtml(this.phoneRotInput)}</textarea>
            </div>

            <div class="phone-card">
              <div class="phone-shift-bar">
                <div style="display:flex;gap:4px;">
                  <button type="button" class="win11-doc-tab ${this.phoneRotMode === 'decrypt' ? 'active' : ''}" data-rmode="decrypt">Decode (-N)</button>
                  <button type="button" class="win11-doc-tab ${this.phoneRotMode === 'encrypt' ? 'active' : ''}" data-rmode="encrypt">Encode (+N)</button>
                </div>
                <div style="display:flex;align-items:center;gap:5px;">
                  <button type="button" id="rot-dec" class="btn-secondary btn-sm" style="padding:3px 9px;">−</button>
                  <input id="rot-shift-val" type="number" min="0" max="25" value="${this.phoneRotShift}" class="text-input" style="width:54px;padding:4px 6px;text-align:center;font-family:var(--font-mono);" />
                  <button type="button" id="rot-inc" class="btn-secondary btn-sm" style="padding:3px 9px;">+</button>
                </div>
              </div>
            </div>

            <div class="phone-card" style="margin-bottom:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:11px;color:#94a3b8;font-weight:600;">OUTPUT (${this.phoneRotMode === 'decrypt' ? `-${this.phoneRotShift}` : `+${this.phoneRotShift}`})</span>
                <button type="button" id="phone-copy-out" class="btn-primary btn-sm" style="padding:3px 10px;font-size:11px;">Copy Output</button>
              </div>
              <div id="phone-rot-out" class="phone-output">${decoded ? escapeHtml(decoded) : '<span style="color:#475569;font-weight:400;">Result appears here...</span>'}</div>
              <div id="phone-rot-fb" style="font-size:11px;color:#38bdf8;margin-top:6px;min-height:15px;"></div>
            </div>
          `
              : `
            <div class="phone-card" style="margin-bottom:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:11px;color:#94a3b8;font-weight:600;">SCRATCH NOTE (COPY / PASTE)</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" id="phone-note-copy" class="btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;">Copy</button>
                  <button type="button" id="phone-note-paste" class="btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;">Paste</button>
                </div>
              </div>
              <textarea id="phone-notes-area" class="phone-textarea" style="min-height:165px;">${escapeHtml(this.phoneQuickNotes)}</textarea>
              <div id="phone-note-fb" style="font-size:11px;color:#38bdf8;margin-top:6px;min-height:15px;"></div>
            </div>
          `
          }

          <div class="phone-home-bar"></div>
        </div>

        <div class="answer-row" style="justify-content:center;flex-wrap:wrap;gap:8px;">
          <button type="button" id="go-r1-drawer" class="btn-secondary btn-sm">Desk Drawer →</button>
          <button type="button" id="go-r1-pc" class="btn-primary btn-sm">Go to Windows PC →</button>
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-ptab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.phoneTab = btn.dataset.ptab;
        this.renderR1Phone();
      });
    });

    if (this.phoneTab === 'rot') {
      const rotIn = this.bodyEl.querySelector('#phone-rot-in');
      const shiftIn = this.bodyEl.querySelector('#rot-shift-val');
      const outEl = this.bodyEl.querySelector('#phone-rot-out');
      const fb = this.bodyEl.querySelector('#phone-rot-fb');
      const clipPill = this.bodyEl.querySelector('#phone-clip-pill');

      const updateOut = () => {
        const res = this._computePhoneRotOutput();
        outEl.innerHTML = res
          ? escapeHtml(res)
          : '<span style="color:#475569;font-weight:400;">Result appears here...</span>';
      };

      rotIn.addEventListener('input', () => {
        this.phoneRotInput = rotIn.value;
        updateOut();
      });

      shiftIn.addEventListener('input', () => {
        const val = Math.max(0, Math.min(25, Number(shiftIn.value) || 0));
        this.phoneRotShift = val;
        updateOut();
      });

      this.bodyEl.querySelector('#rot-dec').addEventListener('click', () => {
        sfx.click();
        this.phoneRotShift = (this.phoneRotShift + 25) % 26;
        this.renderR1Phone();
      });

      this.bodyEl.querySelector('#rot-inc').addEventListener('click', () => {
        sfx.click();
        this.phoneRotShift = (this.phoneRotShift + 1) % 26;
        this.renderR1Phone();
      });

      this.bodyEl.querySelectorAll('[data-rmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.click();
          this.phoneRotMode = btn.dataset.rmode;
          this.renderR1Phone();
        });
      });

      this.bodyEl.querySelector('#phone-paste-btn').addEventListener('click', async () => {
        await this.pasteIntoElement(rotIn, fb);
        this.phoneRotInput = rotIn.value;
        updateOut();
      });

      this.bodyEl.querySelector('#phone-clear-btn').addEventListener('click', () => {
        sfx.click();
        this.phoneRotInput = '';
        rotIn.value = '';
        updateOut();
      });

      this.bodyEl.querySelector('#phone-copy-out').addEventListener('click', async () => {
        const res = this._computePhoneRotOutput();
        if (!res) {
          fb.textContent = 'Nothing to copy yet.';
          return;
        }
        await this.writeClipboard(res);
        sfx.click();
        fb.textContent = `Copied "${res}" — ready to paste into Laptop!`;
        clipPill.textContent = `Clip: ${res.slice(0, 14)}`;
      });
    } else {
      const notesArea = this.bodyEl.querySelector('#phone-notes-area');
      const noteFb = this.bodyEl.querySelector('#phone-note-fb');
      notesArea.addEventListener('input', () => {
        this.phoneQuickNotes = notesArea.value;
      });
      this.bodyEl.querySelector('#phone-note-copy').addEventListener('click', async () => {
        await this.copyFromElement(notesArea, noteFb);
      });
      this.bodyEl.querySelector('#phone-note-paste').addEventListener('click', async () => {
        await this.pasteIntoElement(notesArea, noteFb);
        this.phoneQuickNotes = notesArea.value;
      });
    }

    this.bodyEl.querySelector('#go-r1-drawer').addEventListener('click', () => this.cb.onSwitchTarget('r1_drawer'));
    this.bodyEl.querySelector('#go-r1-pc').addEventListener('click', () => this.cb.onSwitchTarget('r1_pc'));
  }

  renderR1Pc(state) {
    if (!state.r1PcUnlocked) {
      this.setHeader('ROOM 1 · WINDOWS 11', 'FIN-WS-01 — Sign In');
      this.bodyEl.innerHTML = `
        <div class="win11-lock">
          <div style="font-size:36px;font-weight:700;color:#fff;margin-bottom:4px;">22:18</div>
          <div style="font-size:12px;color:#cbd5e1;margin-bottom:20px;">Nexora Finance · Windows 11 Pro</div>
          <div class="win11-avatar">EK</div>
          <div style="font-size:18px;font-weight:600;color:#fff;margin-bottom:14px;">e.kamel</div>
          <form id="r1-pc-form" style="width:min(360px,100%);display:flex;flex-direction:column;gap:10px;">
            <div class="answer-row">
              <input id="r1-pc-in" class="text-input" type="password" placeholder="PIN or Password" autocomplete="off" />
              <button type="button" id="r1-pc-paste" class="btn-secondary btn-sm" title="Paste from Clipboard">Paste</button>
              <button type="submit" class="btn-primary">→</button>
            </div>
            <div style="display:flex;justify-content:center;gap:8px;align-items:center;">
              <button type="button" id="lock-open-phone" class="btn-secondary btn-sm">Open Smartphone ROT Tool →</button>
            </div>
            <div id="r1-pc-fb" class="feedback-msg hidden"></div>
          </form>
        </div>
      `;
      const form = this.bodyEl.querySelector('#r1-pc-form');
      const input = this.bodyEl.querySelector('#r1-pc-in');
      const fb = this.bodyEl.querySelector('#r1-pc-fb');
      input.focus();
      this.bodyEl.querySelector('#r1-pc-paste').addEventListener('click', async () => {
        const pasted = await this.pasteIntoElement(input, null);
        if (!pasted) {
          fb.classList.remove('hidden', 'ok');
          fb.classList.add('err');
          fb.textContent = 'Clipboard empty — copy decoded password from Smartphone first.';
        }
      });
      this.bodyEl.querySelector('#lock-open-phone').addEventListener('click', () => this.cb.onSwitchTarget('r1_phone'));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const ok = await verifyHashedAnswer(input.value, ANSWER_HASHES.r1_pc, { caseSensitive: true });
        fb.classList.remove('hidden', 'err', 'ok');
        if (ok) {
          sfx.success();
          fb.classList.add('ok');
          fb.textContent = 'Welcome, e.kamel';
          setTimeout(() => this.cb.onUnlockR1Pc(), 450);
        } else {
          sfx.error();
          fb.classList.add('err');
          fb.textContent = 'The password is incorrect. Try again.';
        }
      });
      return;
    }

    // Windows 11 Desktop Recreation (win11React-inspired) with full copy/paste
    this.setHeader('ROOM 1 · WINDOWS 11 DESKTOP', 'FIN-WS-01 — e.kamel');
    const isNotepad = this.winApp === 'creds' || this.winApp === 'memo' || this.winApp === 'scratch';
    const winTitle =
      this.winApp === 'creds'
        ? 'portal_creds.txt — Notepad'
        : this.winApp === 'memo'
        ? 'audit_memo_rot5.txt — Notepad'
        : this.winApp === 'scratch'
        ? 'scratchpad.txt — Notepad'
        : this.winApp === 'browser'
        ? 'Microsoft Edge — Nexora Finance'
        : this.winApp === 'explorer'
        ? 'File Explorer — Desktop'
        : 'Recycle Bin';

    const notepadContent =
      this.winApp === 'creds'
        ? ROOM1_DATA.windowsCredsFile
        : this.winApp === 'memo'
        ? ROOM1_DATA.windowsRotMemo
        : this.winScratchText;

    const winBody = isNotepad
      ? `
        <div class="win11-notepad-bar">
          <div class="win11-notepad-tabs">
            <button type="button" class="win11-doc-tab ${this.winApp === 'creds' ? 'active' : ''}" data-wopen="creds">portal_creds.txt</button>
            <button type="button" class="win11-doc-tab ${this.winApp === 'memo' ? 'active' : ''}" data-wopen="memo">audit_memo_rot5.txt</button>
            <button type="button" class="win11-doc-tab ${this.winApp === 'scratch' ? 'active' : ''}" data-wopen="scratch">scratchpad.txt</button>
          </div>
          <div style="display:flex;gap:5px;align-items:center;">
            <button type="button" id="w11-np-select" class="win11-doc-tab">Select All</button>
            <button type="button" id="w11-np-copy" class="win11-doc-tab" style="background:#0284c7;color:#fff;border-color:#0284c7;">Copy</button>
            ${
              this.winApp === 'scratch'
                ? `<button type="button" id="w11-np-paste" class="win11-doc-tab" style="background:#059669;color:#fff;border-color:#059669;">Paste</button>`
                : ''
            }
          </div>
        </div>
        <textarea id="w11-notepad-area" class="win11-notepad-area" ${this.winApp === 'scratch' ? '' : 'readonly'} placeholder="Select text and Copy (Ctrl+C), or switch to scratchpad.txt to Paste...">${escapeHtml(notepadContent)}</textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;gap:8px;flex-wrap:wrap;">
          <span id="w11-np-fb" style="font-size:11px;color:#475569;">${
            this.winApp === 'scratch'
              ? 'Editable scratchpad · Ctrl+V / Paste supported.'
              : 'Tip: Highlight any line & press Ctrl+C or click Copy, then paste on Smartphone or Browser.'
          }</span>
          <button type="button" id="w11-open-phone" class="win11-doc-tab">Smartphone ROT →</button>
        </div>
      `
      : this.winApp === 'browser'
      ? this.renderFinancePortal()
      : this.winApp === 'explorer'
      ? `
        <div style="font-size:12px;color:#475569;margin-bottom:8px;">This PC &gt; Desktop</div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <button type="button" class="paper-card" style="background:#f1f5f9;color:#0f172a;" data-wopen="creds">portal_creds.txt (1 KB)</button>
          <button type="button" class="paper-card" style="background:#f1f5f9;color:#0f172a;" data-wopen="memo">audit_memo_rot5.txt (1 KB)</button>
          <button type="button" class="paper-card" style="background:#f1f5f9;color:#0f172a;" data-wopen="scratch">scratchpad.txt (Editable)</button>
          <button type="button" class="paper-card" style="background:#f1f5f9;color:#0f172a;" data-wopen="browser">Finance Portal.url</button>
        </div>`
      : `<div class="code-block" style="background:#f8fafc;color:#475569;border-color:#cbd5e1;">${escapeHtml(ROOM1_DATA.recycleNote)}</div>`;

    this.bodyEl.innerHTML = `
      <div class="win11-shell">
        <div class="win11-desktop-area">
          <div class="win11-icons-col">
            <button type="button" class="win11-icon-btn" data-wopen="creds">
              <span class="win11-glyph" style="background:#38bdf8;color:#0f172a;">TXT</span>
              <span>portal_creds</span>
            </button>
            <button type="button" class="win11-icon-btn" data-wopen="memo">
              <span class="win11-glyph" style="background:#a78bfa;color:#0f172a;">ROT</span>
              <span>audit_memo</span>
            </button>
            <button type="button" class="win11-icon-btn" data-wopen="scratch">
              <span class="win11-glyph" style="background:#34d399;color:#0f172a;">PAD</span>
              <span>scratchpad</span>
            </button>
            <button type="button" class="win11-icon-btn" data-wopen="browser">
              <span class="win11-glyph" style="background:#0284c7;color:#fff;">E</span>
              <span>Edge Browser</span>
            </button>
            <button type="button" class="win11-icon-btn" data-wopen="explorer">
              <span class="win11-glyph" style="background:#f59e0b;color:#0f172a;">DIR</span>
              <span>Explorer</span>
            </button>
            <button type="button" class="win11-icon-btn" data-wopen="recycle">
              <span class="win11-glyph" style="background:#64748b;color:#fff;">BIN</span>
              <span>Recycle Bin</span>
            </button>
          </div>

          ${
            this.winApp
              ? `
            <div class="win11-window ${this.winMaximized ? 'maximized' : ''}">
              <div class="win11-titlebar">
                <span>${winTitle}</span>
                <div class="win11-win-controls">
                  <button type="button" id="w11-min" title="Minimize">—</button>
                  <button type="button" id="w11-max" title="Maximize">▢</button>
                  <button type="button" id="w11-close" class="close-x" title="Close">✕</button>
                </div>
              </div>
              <div class="win11-win-body">${winBody}</div>
            </div>
          `
              : ''
          }

          ${
            this.winStartOpen
              ? `
            <div class="win11-start-menu">
              <div style="font-size:12px;font-weight:600;color:#cbd5e1;margin-bottom:10px;">Pinned</div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px;">
                <button type="button" class="paper-card" style="padding:8px;text-align:center;" data-wopen="browser">Edge</button>
                <button type="button" class="paper-card" style="padding:8px;text-align:center;" data-wopen="explorer">Explorer</button>
                <button type="button" class="paper-card" style="padding:8px;text-align:center;" data-wopen="creds">Notepad</button>
              </div>
              <div style="border-top:1px solid rgba(255,255,255,0.12);padding-top:10px;display:flex;justify-content:space-between;font-size:12px;color:#e2e8f0;">
                <span>e.kamel (Finance)</span>
                <span style="color:var(--accent);">Signed In</span>
              </div>
            </div>
          `
              : ''
          }
        </div>

        <div class="win11-taskbar">
          <div style="width:72px;font-size:11px;color:#94a3b8;">Win 11</div>
          <div class="win11-tb-center">
            <button type="button" id="w11-start-btn" class="win11-tb-btn ${this.winStartOpen ? 'active' : ''}" title="Start">⊞</button>
            <button type="button" class="win11-tb-btn ${this.winApp === 'explorer' ? 'active' : ''}" data-wopen="explorer" title="File Explorer">📁</button>
            <button type="button" class="win11-tb-btn ${this.winApp === 'browser' ? 'active' : ''}" data-wopen="browser" title="Microsoft Edge">🌐</button>
            <button type="button" class="win11-tb-btn ${isNotepad ? 'active' : ''}" data-wopen="creds" title="Notepad">📝</button>
          </div>
          <div style="font-family:var(--font-mono);font-size:11px;color:#cbd5e1;">22:18</div>
        </div>
      </div>
    `;

    this.bodyEl.querySelector('#w11-start-btn')?.addEventListener('click', () => {
      sfx.click();
      this.winStartOpen = !this.winStartOpen;
      this.renderR1Pc(state);
    });
    this.bodyEl.querySelector('#w11-min')?.addEventListener('click', () => {
      sfx.click();
      this.winApp = null;
      this.renderR1Pc(state);
    });
    this.bodyEl.querySelector('#w11-max')?.addEventListener('click', () => {
      sfx.click();
      this.winMaximized = !this.winMaximized;
      this.renderR1Pc(state);
    });
    this.bodyEl.querySelector('#w11-close')?.addEventListener('click', () => {
      sfx.click();
      this.winApp = null;
      this.winMaximized = false;
      this.renderR1Pc(state);
    });
    this.bodyEl.querySelectorAll('[data-wopen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.winApp = btn.dataset.wopen;
        this.winStartOpen = false;
        this.renderR1Pc(state);
      });
    });

    const npArea = this.bodyEl.querySelector('#w11-notepad-area');
    const npFb = this.bodyEl.querySelector('#w11-np-fb');
    if (npArea) {
      if (this.winApp === 'scratch') {
        npArea.addEventListener('input', () => {
          this.winScratchText = npArea.value;
        });
      }
      this.bodyEl.querySelector('#w11-np-select')?.addEventListener('click', () => {
        sfx.click();
        npArea.focus();
        npArea.select();
      });
      this.bodyEl.querySelector('#w11-np-copy')?.addEventListener('click', async () => {
        await this.copyFromElement(npArea, npFb);
      });
      this.bodyEl.querySelector('#w11-np-paste')?.addEventListener('click', async () => {
        await this.pasteIntoElement(npArea, npFb);
        this.winScratchText = npArea.value;
      });
      this.bodyEl.querySelector('#w11-open-phone')?.addEventListener('click', () => this.cb.onSwitchTarget('r1_phone'));
    }

    const portalForm = this.bodyEl.querySelector('#portal-login-form');
    if (portalForm) {
      const pUser = this.bodyEl.querySelector('#p-user');
      const pPass = this.bodyEl.querySelector('#p-pass');
      this.bodyEl.querySelector('#p-user-paste')?.addEventListener('click', () => this.pasteIntoElement(pUser));
      this.bodyEl.querySelector('#p-pass-paste')?.addEventListener('click', () => this.pasteIntoElement(pPass));
      portalForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const u = pUser.value.trim().toLowerCase();
        const p = pPass.value;
        const okPass = await verifyHashedAnswer(p, ANSWER_HASHES.r1_portal, { caseSensitive: true });
        const fb = this.bodyEl.querySelector('#portal-fb');
        if (u === 'e.kamel' && okPass) {
          sfx.success();
          this.portalLoggedIn = true;
          this.renderR1Pc(state);
        } else {
          sfx.error();
          fb.classList.remove('hidden');
          fb.textContent = 'Invalid Finance Portal credentials.';
        }
      });
    }

    this.bodyEl.querySelector('#portal-url-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const rawUrl = this.bodyEl.querySelector('#portal-url-in')?.value || '';
      const match = rawUrl.match(/emp_id\s*=\s*(\d+)/i);
      const nextId = match ? Number(match[1]) : 104;
      sfx.click();
      this.portalEmpId = nextId;
      if (nextId === 101) {
        this.cb.onClueDiscovered('Room 1 Token (IDOR emp_id=101): BR3ACH');
      }
      this.renderR1Pc(state);
    });

    this.bodyEl.querySelector('#copy-door-token')?.addEventListener('click', async () => {
      await this.writeClipboard('BR3ACH');
      sfx.click();
      const btn = this.bodyEl.querySelector('#copy-door-token');
      if (btn) btn.textContent = 'Copied BR3ACH';
    });
  }

  renderFinancePortal() {
    if (!this.portalLoggedIn) {
      return `
        <div style="background:#f8fafc;color:#0f172a;border-radius:8px;padding:12px;">
          <div style="font-size:11px;font-family:var(--font-mono);color:#475569;margin-bottom:6px;padding:4px 8px;background:#e2e8f0;border-radius:4px;">
            http://finance.corp.local/ledger?emp_id=104
          </div>
          <h4 style="margin:8px 0 10px;">Nexora Internal Finance Portal</h4>
          <form id="portal-login-form" style="display:flex;flex-direction:column;gap:8px;max-width:340px;">
            <div style="display:flex;gap:6px;">
              <input id="p-user" class="text-input" style="background:#fff;color:#0f172a;" placeholder="Username" />
              <button type="button" id="p-user-paste" class="win11-doc-tab">Paste</button>
            </div>
            <div style="display:flex;gap:6px;">
              <input id="p-pass" class="text-input" style="background:#fff;color:#0f172a;" type="password" placeholder="Password" />
              <button type="button" id="p-pass-paste" class="win11-doc-tab">Paste</button>
            </div>
            <button type="submit" class="btn-primary btn-sm">Sign In</button>
            <div id="portal-fb" class="feedback-msg err hidden"></div>
          </form>
        </div>
      `;
    }

    const prof = ROOM1_DATA.portalProfiles[this.portalEmpId];
    return `
      <div style="background:#f8fafc;color:#0f172a;border-radius:8px;padding:10px;">
        <form id="portal-url-form" style="display:flex;gap:6px;margin-bottom:8px;align-items:center;">
          <input id="portal-url-in" class="text-input" style="flex:1;background:#fff;color:#0f172a;font-family:var(--font-mono);font-size:11.5px;padding:5px 8px;" value="http://finance.corp.local/ledger?emp_id=${this.portalEmpId}" />
          <button type="submit" class="win11-doc-tab" style="background:#0284c7;color:#fff;border-color:#0284c7;">Go</button>
        </form>
        ${
          prof
            ? `
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-bottom:8px;">
            <strong>Profile #${this.portalEmpId} · ${escapeHtml(prof.name)}</strong>
            <span style="font-size:11px;color:${this.portalEmpId === 101 ? '#dc2626' : '#059669'};font-weight:700;">${escapeHtml(prof.role)}</span>
          </div>
          <table class="net-table" style="color:#0f172a;margin-bottom:10px;">
            <thead><tr><th style="color:#0369a1;">Department</th><th style="color:#0369a1;">Account</th><th style="color:#0369a1;">Balance</th></tr></thead>
            <tbody>
              <tr><td>${escapeHtml(prof.dept)}</td><td>${escapeHtml(prof.account)}</td><td>${escapeHtml(prof.balance)}</td></tr>
            </tbody>
          </table>
          ${
            prof.secret
              ? `<div style="padding:8px 10px;border-radius:6px;background:#fef3c7;border:1px solid #f59e0b;color:#1e293b;font-family:var(--font-mono);display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span>[CONFIDENTIAL IT PROFILE] <strong>${escapeHtml(prof.secret)}</strong></span>
                  <button type="button" id="copy-door-token" class="win11-doc-tab">Copy Code</button>
                </div>`
              : `<div style="font-size:11px;color:#64748b;">Standard user view (?emp_id=${this.portalEmpId}). Directory IDs range 101–104.</div>`
          }
        `
            : `<div class="feedback-msg err">404 Profile #${this.portalEmpId} not found. Valid employee directory range: emp_id=101..104</div>`
        }
      </div>
    `;
  }

  // ==================== ROOM 2: IT DEPARTMENT ====================
  renderR2Whiteboard() {
    this.setHeader('ROOM 2 · IT DEPARTMENT', 'Whiteboard & Sticky Notes');
    this.cb.onClueDiscovered('R2 Linux Login: sysadmin / RootKit42?');
    this.bodyEl.innerHTML = `<div class="paper-preview">${escapeHtml(ROOM2_DATA.whiteboardText).replace(/\n/g, '<br>')}</div>`;
  }

  renderR2Cabinet() {
    this.setHeader('ROOM 2 · IT DEPARTMENT', 'IT Hardware Cabinet & Confiscated Evidence');
    this.cb.onClueDiscovered('Evidence USB: Rogue MAC DE:AD:BE:EF:09:99 (10.20.40.99)');
    this.bodyEl.innerHTML = `
      <div class="code-block">${escapeHtml(ROOM2_DATA.cabinetNote)}</div>
      <div class="code-block" style="border-color:#f59e0b;color:#fde68a;">${escapeHtml(ROOM2_DATA.cabinetUsbReport)}</div>
    `;
  }

  renderR2Cctv() {
    this.setHeader('ROOM 2 · SECURITY CONTROL', 'CCTV 4-Camera Surveillance Replay');
    const cur = ROOM2_DATA.cctvFeeds[this.selectedCctvIdx] || ROOM2_DATA.cctvFeeds[2];
    this.cb.onClueDiscovered('CCTV CAM-03: Intruder entered Room 3 Server Vault @ 22:14');
    this.bodyEl.innerHTML = `
      <p style="margin:0;font-size:13px;color:var(--muted);">
        Select any surveillance camera channel to inspect recorded facility movement around the breach window.
      </p>
      <div class="fw-builder-grid">
        ${ROOM2_DATA.cctvFeeds
          .map(
            (f, idx) => `
          <button type="button" class="paper-card ${idx === this.selectedCctvIdx ? 'active' : ''}" style="text-align:left;border-color:${
              idx === 2 ? 'var(--danger)' : 'var(--border-strong)'
            };" data-cctv="${idx}">
            <div style="font-family:var(--font-mono);font-size:11px;font-weight:700;color:${idx === 2 ? 'var(--danger)' : 'var(--primary)'};">${f.time}</div>
            <div style="font-weight:700;font-size:13px;color:var(--text);margin-top:2px;">${f.cam}</div>
          </button>`
          )
          .join('')}
      </div>
      <div class="code-block" style="border-color:${this.selectedCctvIdx === 2 ? '#e11d48' : '#38bdf8'};">
        <strong>${cur.cam}</strong> [${cur.time}]\n${cur.event}
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-cctv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.selectedCctvIdx = Number(btn.dataset.cctv);
        this.renderR2Cctv();
      });
    });
  }

  renderR2Pc(state) {
    if (!state.r2PcUnlocked) {
      this.setHeader('ROOM 2 · KALI LINUX', 'IT-LIN-02 — LightDM Login');
      this.bodyEl.innerHTML = `
        <div class="kali-shell" style="height:360px;align-items:center;justify-content:center;padding:24px;text-align:center;">
          <div style="font-family:var(--font-mono);font-size:12px;color:#38bdf8;margin-bottom:8px;">KALI LINUX · IT-LIN-02</div>
          <div style="font-size:19px;font-weight:700;color:#fff;margin-bottom:14px;">sysadmin</div>
          <form id="r2-pc-form" class="answer-box" style="width:min(360px,100%);text-align:left;">
            <label for="r2-pc-in" style="font-size:12px;font-weight:600;">Password</label>
            <div class="answer-row">
              <input id="r2-pc-in" class="text-input" type="password" placeholder="Password" autocomplete="off" />
              <button type="submit" class="btn-primary">Log In</button>
            </div>
            <div id="r2-pc-fb" class="feedback-msg hidden"></div>
          </form>
        </div>
      `;
      const form = this.bodyEl.querySelector('#r2-pc-form');
      const input = this.bodyEl.querySelector('#r2-pc-in');
      const fb = this.bodyEl.querySelector('#r2-pc-fb');
      input.focus();
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const ok = await verifyHashedAnswer(input.value, ANSWER_HASHES.r2_pc, { caseSensitive: true });
        fb.classList.remove('hidden', 'err', 'ok');
        if (ok) {
          sfx.success();
          fb.classList.add('ok');
          fb.textContent = 'Starting Xfce session...';
          setTimeout(() => this.cb.onUnlockR2Pc(), 450);
        } else {
          sfx.error();
          fb.classList.add('err');
          fb.textContent = 'Authentication failed.';
        }
      });
      return;
    }

    // Kali Linux Desktop Environment (Terminal + Ghidra/IDA RE + NexoraOps App)
    this.setHeader('ROOM 2 · KALI LINUX DESKTOP', 'sysadmin@kali (10.20.40.12)');
    this.bodyEl.innerHTML = `
      <div class="kali-shell">
        <div class="kali-topbar">
          <span>Applications · Kali Linux</span>
          <span>eth0: 10.20.40.12/24 · sysadmin</span>
        </div>
        <div class="kali-workspace">
          <div class="kali-dock">
            <button type="button" class="kali-dock-btn ${this.linuxTab === 'terminal' ? 'active' : ''}" data-ltab="terminal" title="Root Terminal">&gt;_</button>
            <button type="button" class="kali-dock-btn ${this.linuxTab === 're' ? 'active' : ''}" data-ltab="re" title="Ghidra / IDA Disassembler">RE</button>
            <button type="button" class="kali-dock-btn ${this.linuxTab === 'org' ? 'active' : ''}" data-ltab="org" title="NexoraOps Organization App">OPS</button>
            <button type="button" class="kali-dock-btn ${this.linuxTab === 'files' ? 'active' : ''}" data-ltab="files" title="File Manager">DIR</button>
            <button type="button" class="kali-dock-btn ${this.linuxTab === 'notes' ? 'active' : ''}" data-ltab="notes" title="Notes">TXT</button>
          </div>
          <div class="kali-main">
            ${
              this.linuxTab === 'terminal'
                ? `
              <div style="flex:1;display:flex;flex-direction:column;background:#04070d;border:1px solid #1e293b;border-radius:8px;padding:10px;font-family:var(--font-mono);font-size:12px;overflow:hidden;">
                <div id="lin-out" style="flex:1;overflow-y:auto;white-space:pre-wrap;color:#cbd5e1;margin-bottom:8px;">${escapeHtml(
                  this.termHistory.join('\n')
                )}</div>
                <form id="lin-form" style="display:flex;gap:8px;align-items:center;border-top:1px solid #1e293b;padding-top:6px;">
                  <span style="color:#38bdf8;">${escapeHtml(this.linuxTerm.getPrompt())}</span>
                  <input id="lin-in" type="text" autocomplete="off" placeholder="Enter command..." style="flex:1;background:transparent;border:none;color:#fff;font-family:var(--font-mono);font-size:12px;outline:none;" />
                </form>
              </div>
            `
                : this.linuxTab === 're'
                ? `
              <div style="flex:1;display:flex;flex-direction:column;gap:8px;overflow:auto;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:13px;color:#38bdf8;">Ghidra / IDA Reverse Engineering Suite</strong>
                  ${
                    this.reLoaded
                      ? `<div style="display:flex;gap:4px;">
                          <button type="button" class="win11-doc-tab ${this.reView === 'c' ? 'active' : ''}" data-review="c">Decompiler (C)</button>
                          <button type="button" class="win11-doc-tab ${this.reView === 'asm' ? 'active' : ''}" data-review="asm">ASM (check_login)</button>
                          <button type="button" class="win11-doc-tab ${this.reView === 'strings' ? 'active' : ''}" data-review="strings">Strings</button>
                        </div>`
                      : ''
                  }
                </div>
                ${
                  !this.reLoaded
                    ? `
                  <div class="modal-callout">
                    Select an organization binary to disassemble and analyze its authentication routine:<br>
                    <code>${ROOM2_DATA.reBinary.path}</code> (64-bit ELF)
                  </div>
                  <div>
                    <button type="button" id="load-re-bin" class="btn-primary btn-sm">Analyze nexora_ops in Ghidra / IDA →</button>
                  </div>
                `
                    : `
                  <div class="code-block" style="margin:0;flex:1;overflow:auto;">${escapeHtml(
                    this.reView === 'c'
                      ? ROOM2_DATA.reBinary.cCode
                      : this.reView === 'asm'
                      ? ROOM2_DATA.reBinary.asmLines
                      : '0x2010: "ops_admin"\n0x2024: "N0c#V4ult26"\n0x2040: "strcmp@PLT"'
                  )}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div style="display:flex;gap:6px;">
                      <button type="button" id="copy-re-user" class="btn-secondary btn-sm">Copy User</button>
                      <button type="button" id="copy-re-pass" class="btn-secondary btn-sm">Copy Pass</button>
                    </div>
                    <button type="button" class="btn-primary btn-sm" data-ltab="org">Open NexoraOps App →</button>
                  </div>
                `
                }
              </div>
            `
                : this.linuxTab === 'org'
                ? `
              <div style="flex:1;display:flex;flex-direction:column;gap:8px;overflow:auto;">
                <strong style="font-size:13px;color:#38bdf8;">NexoraOps — Internal Organization Client</strong>
                ${
                  !this.orgUnlocked
                    ? `
                  <p style="margin:0;font-size:12px;color:#cbd5e1;">Enter operator credentials (analyze <code>~/apps/nexora_ops</code> in Ghidra/IDA if unknown).</p>
                  <form id="org-login-form" class="answer-box" style="max-width:360px;">
                    <div style="display:flex;gap:6px;">
                      <input id="org-user" class="text-input" placeholder="Operator Username" autocomplete="off" />
                      <button type="button" id="org-u-paste" class="btn-secondary btn-sm">Paste</button>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <input id="org-pass" class="text-input" type="password" placeholder="Operator Password" autocomplete="off" />
                      <button type="button" id="org-p-paste" class="btn-secondary btn-sm">Paste</button>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <button type="button" class="btn-secondary btn-sm" data-ltab="re">Inspect in Ghidra/IDA</button>
                      <button type="submit" class="btn-primary btn-sm">Authenticate</button>
                    </div>
                    <div id="org-fb" class="feedback-msg hidden"></div>
                  </form>
                `
                    : `
                  <div class="feedback-msg ok" style="font-size:12px;">OPERATOR AUTHENTICATED · Internal Infrastructure Topology Loaded</div>
                  <div class="code-block" style="margin:0;">[NEXORA INTERNAL INFRASTRUCTURE DIAGRAM · 10.20.40.0/24]
  ├── 10.20.40.12 : IT-LIN-02 (Current Kali Host)
  ├── 10.20.40.21 : FTP Drop Server (Contains ssh_backup.txt)
  └── 10.20.40.34 : SSH Log Bastion (Audit Logs -> Room 2 Key)

Next Action: Open Terminal (&gt;_), run nmap / ftp / ssh to recover auth_audit.log!</div>
                  <div style="text-align:right;">
                    <button type="button" class="btn-primary btn-sm" data-ltab="terminal">Open Kali Terminal →</button>
                  </div>
                `
                }
              </div>
            `
                : this.linuxTab === 'files'
                ? `<div class="code-block">/home/sysadmin/\n  apps/\n    nexora_ops   [ELF Binary — Load in Ghidra/IDA]\n  notes.txt\n  interfaces.bak</div>`
                : `<div class="code-block">${escapeHtml(this.linuxTerm.execute('cat notes.txt').output)}</div>`
            }
          </div>
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-ltab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.linuxTab = btn.dataset.ltab;
        this.renderR2Pc(state);
      });
    });

    this.bodyEl.querySelector('#load-re-bin')?.addEventListener('click', () => {
      sfx.success();
      this.reLoaded = true;
      this.cb.onClueDiscovered(`RE Binary (strcmp): ${ROOM2_DATA.reBinary.user} / ${ROOM2_DATA.reBinary.pass}`);
      this.renderR2Pc(state);
    });

    this.bodyEl.querySelectorAll('[data-review]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.reView = btn.dataset.review;
        this.renderR2Pc(state);
      });
    });

    this.bodyEl.querySelector('#copy-re-user')?.addEventListener('click', async () => {
      await this.writeClipboard(ROOM2_DATA.reBinary.user);
      sfx.click();
      this.bodyEl.querySelector('#copy-re-user').textContent = 'Copied User';
    });

    this.bodyEl.querySelector('#copy-re-pass')?.addEventListener('click', async () => {
      await this.writeClipboard(ROOM2_DATA.reBinary.pass);
      sfx.click();
      this.bodyEl.querySelector('#copy-re-pass').textContent = 'Copied Pass';
    });

    const orgForm = this.bodyEl.querySelector('#org-login-form');
    if (orgForm) {
      const oU = this.bodyEl.querySelector('#org-user');
      const oP = this.bodyEl.querySelector('#org-pass');
      this.bodyEl.querySelector('#org-u-paste')?.addEventListener('click', () => this.pasteIntoElement(oU));
      this.bodyEl.querySelector('#org-p-paste')?.addEventListener('click', () => this.pasteIntoElement(oP));
      orgForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fb = this.bodyEl.querySelector('#org-fb');
        fb.classList.remove('hidden', 'err', 'ok');
        if (oU.value.trim() === ROOM2_DATA.reBinary.user && oP.value === ROOM2_DATA.reBinary.pass) {
          sfx.success();
          this.orgUnlocked = true;
          this.cb.onClueDiscovered('NexoraOps Map: FTP (.21) -> SSH Bastion (.34)');
          this.renderR2Pc(state);
        } else {
          sfx.error();
          fb.classList.add('err');
          fb.textContent = 'Invalid credentials. Disassemble nexora_ops in Ghidra/IDA first.';
        }
      });
    }

    const linForm = this.bodyEl.querySelector('#lin-form');
    const linIn = this.bodyEl.querySelector('#lin-in');
    const linOut = this.bodyEl.querySelector('#lin-out');
    if (linForm && linIn) {
      linIn.focus();
      linIn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp' && this.cmdHistory.length > 0) {
          e.preventDefault();
          this.cmdHistIdx = Math.max(0, this.cmdHistIdx === -1 ? this.cmdHistory.length - 1 : this.cmdHistIdx - 1);
          linIn.value = this.cmdHistory[this.cmdHistIdx];
        } else if (e.key === 'ArrowDown' && this.cmdHistIdx !== -1) {
          e.preventDefault();
          this.cmdHistIdx = Math.min(this.cmdHistory.length, this.cmdHistIdx + 1);
          linIn.value = this.cmdHistory[this.cmdHistIdx] || '';
        }
      });

      linForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = linIn.value;
        const promptBefore = this.linuxTerm.getPrompt();
        const isPassPrompt = this.linuxTerm.mode === 'ssh_pass';
        if (!isPassPrompt && raw.trim()) {
          this.cmdHistory.push(raw);
          this.cmdHistIdx = -1;
        }
        const res = this.linuxTerm.execute(raw);
        if (res.clear) {
          this.termHistory = [];
        } else {
          this.termHistory.push(`${promptBefore} ${isPassPrompt ? '********' : raw}`);
          if (res.output) this.termHistory.push(res.output);
        }
        this.renderR2Pc(state);
        setTimeout(() => {
          const outEl = this.bodyEl.querySelector('#lin-out');
          if (outEl) outEl.scrollTop = outEl.scrollHeight;
        }, 0);
      });
      if (linOut) linOut.scrollTop = linOut.scrollHeight;
    }
  }

  // ==================== ROOM DOORS (1->2 & 2->3) ====================
  renderRoomDoor(doorNum, state) {
    const isUnlocked = (doorNum === 1 && state.roomUnlocked >= 2) || (doorNum === 2 && state.roomUnlocked >= 3);
    this.setHeader(`ROOM ${doorNum} · ACCESS KEYPAD`, `Door to Room ${doorNum + 1}`);
    if (isUnlocked) {
      this.bodyEl.innerHTML = `<div class="feedback-msg ok">Door ${doorNum} is unlocked and open! Walk straight through into Room ${doorNum + 1}.</div>`;
      return;
    }
    this.bodyEl.innerHTML = `
      <form id="door-form" class="answer-box">
        <label for="door-in" style="font-size:12px;font-weight:600;">
          Enter Room ${doorNum} Access Code / Flag Fragment ${doorNum}
        </label>
        <div class="answer-row">
          <input id="door-in" class="text-input" type="text" placeholder="Enter code" autocomplete="off" />
          <button type="submit" class="btn-primary">Unlock Door</button>
        </div>
        <div id="door-fb" class="feedback-msg hidden"></div>
      </form>
    `;
    const form = this.bodyEl.querySelector('#door-form');
    const input = this.bodyEl.querySelector('#door-in');
    const fb = this.bodyEl.querySelector('#door-fb');
    input.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const targetHash = doorNum === 1 ? ANSWER_HASHES.r1_door : ANSWER_HASHES.r2_door;
      const ok = await verifyHashedAnswer(input.value, targetHash, { caseSensitive: true });
      fb.classList.remove('hidden', 'err', 'ok');
      if (ok) {
        sfx.success();
        fb.classList.add('ok');
        fb.textContent = `CODE ACCEPTED · Opening Door to Room ${doorNum + 1}...`;
        setTimeout(() => this.cb.onUnlockRoomDoor(doorNum), 550);
      } else {
        sfx.error();
        fb.classList.add('err');
        fb.textContent =
          doorNum === 1
            ? 'Invalid code. Log into the Finance Portal (?emp_id=104) and inspect emp_id=101 via IDOR.'
            : 'Invalid code. Reverse nexora_ops in Ghidra/IDA -> check NexoraOps -> SSH auth_audit.log.';
      }
    });
  }

  // ==================== ROOM 3: SERVER ROOM ====================
  isR3AllFixed() {
    return this.r3CableFixed && this.r3FirewallFixed;
  }

  renderR3Diagram() {
    this.setHeader('ROOM 3 · WALL TOPOLOGY SCREEN', 'Nexora Core Architecture & Rack Cabling');
    this.bodyEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="font-size:12px;color:var(--muted);">Reference this blueprint — click any device box to jump directly to its hardware panel.</span>
        <button type="button" id="r3-zoom-btn" class="btn-secondary btn-sm">${this.diagramZoomed ? '100%' : 'Zoom 145%'}</button>
      </div>
      <div style="overflow:auto;border:1px solid var(--border);border-radius:10px;background:#07101f;padding:12px;">
        <svg viewBox="0 0 820 360" style="width:${this.diagramZoomed ? '145%' : '100%'};height:auto;display:block;font-family:var(--font-mono);">
          <line x1="160" y1="68" x2="160" y2="320" stroke="#f1f5f9" stroke-width="4" />
          <text x="305" y="122" fill="#e2e8f0" font-size="11" font-weight="bold">PATCH-A → SW-IN   [WHITE · OK]</text>
          <text x="305" y="206" fill="#fca5a5" font-size="11" font-weight="bold">SW-OUT  → FW-IN   [FIX RED CABLE!]</text>
          <text x="305" y="290" fill="#e2e8f0" font-size="11" font-weight="bold">FW-OUT  → RTR-IN  [WHITE · OK]</text>
          <text x="305" y="336" fill="#fda4af" font-size="11" font-weight="bold">(!) DISCONNECT RTR-BYPASS</text>
          ${svgNode(40, 22, 245, 50, 'PATCH PANEL · U4 [Click]', 'PATCH-A · White Cable OK', '#0284c7', 'r3_patch')}
          ${svgNode(40, 106, 245, 50, 'SWITCH · SW-DIST-01 [Click]', 'SW-IN (OK) | SW-OUT -> MOVE RED', '#2563eb', 'r3_switch')}
          ${svgNode(40, 190, 245, 50, 'FIREWALL · FW-EDGE-01 [Click]', 'FW-IN (EMPTY!) | Build ACL', '#e11d48', 'r3_firewall')}
          ${svgNode(40, 274, 245, 50, 'ROUTER · RTR-CORE-01 [Click]', 'RTR-IN (OK) | [X] RTR-BYPASS', '#8b5cf6', 'r3_router')}

          ${svgNode(520, 22, 275, 50, 'SWITCH PORT MIRROR [Click]', 'Inspect Gi0/7 rogue traffic', '#0284c7', 'r3_switch')}
          ${svgNode(520, 106, 275, 54, 'PORT Gi0/7 · MAC :09:99 [!]', 'Mirror Gi0/7 -> Hostile C2 IP', '#f59e0b', 'r3_switch')}
          ${svgNode(520, 190, 275, 54, 'FIREWALL ACL ENGINE [Click]', 'Deploy DENY rule closing leak', '#e11d48', 'r3_firewall')}
          ${svgNode(520, 274, 275, 50, 'SRV-VAULT-01 [Click]', 'Final Flag Console (.50.10)', '#10b981', 'r3_server')}
        </svg>
      </div>
      ${this.renderRackStrip('r3_diagram')}
    `;
    this.bodyEl.querySelector('#r3-zoom-btn').addEventListener('click', () => {
      sfx.click();
      this.diagramZoomed = !this.diagramZoomed;
      this.renderR3Diagram();
    });
    this.bodyEl.querySelectorAll('[data-svgjump]').forEach((node) => {
      node.addEventListener('click', () => {
        sfx.click();
        this.cb.onSwitchTarget(node.dataset.svgjump);
      });
    });
    this.bindRackStrip();
  }

  renderR3Switch() {
    this.setHeader('ROOM 3 · CORE SWITCH', 'SW-DIST-01 (10.20.50.2) — SPAN Port Mirroring');
    this.bodyEl.innerHTML = `
      <p style="margin:0;font-size:13px;color:var(--muted);">
        Use <strong>Mirror</strong> on suspicious ports to capture live egress traffic for your Firewall blocking rule.
      </p>
      <table class="net-table">
        <thead><tr><th>Port</th><th>Connected Device</th><th>Status</th><th>SPAN Action</th></tr></thead>
        <tbody>
          ${ROOM3_DATA.switchPorts
            .map(
              (p) => `
            <tr>
              <td><strong>${p.port}</strong></td>
              <td>${p.desc}</td>
              <td>${p.status}</td>
              <td><button type="button" class="btn-secondary btn-sm" data-span="${p.port}">${
                this.mirroredPort === p.port ? 'Mirroring ON' : 'Mirror'
              }</button></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
      ${
        this.mirroredPort === 'Gi0/7'
          ? `<div class="code-block" style="border-color:#f59e0b;color:#fde68a;">${escapeHtml(ROOM3_DATA.pcapReadout)}</div>`
          : this.mirroredPort
          ? `<div class="code-block">[SPAN ${this.mirroredPort}] Normal corporate baseline traffic. No exfiltration anomalies.</div>`
          : ''
      }
      ${this.renderRackStrip('r3_switch')}
    `;

    this.bodyEl.querySelectorAll('[data-span]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.mirroredPort = btn.dataset.span;
        if (this.mirroredPort === 'Gi0/7') {
          this.cb.onClueDiscovered('PCAP Gi0/7: Rogue 10.20.40.99 -> C2 185.199.110.53:8443');
        }
        this.renderR3Switch();
      });
    });
    this.bindRackStrip();
  }

  renderR3Router() {
    this.setHeader('ROOM 3 · CORE ROUTER', 'RTR-CORE-01 (10.20.50.1) — Security Status & Telemetry');
    const allDone = this.isR3AllFixed();
    if (allDone) this.cb.onR3UnitFixed?.('r3_router', true);

    this.bodyEl.innerHTML = `
      <div class="feedback-msg ${allDone ? 'ok' : 'err'}" style="font-size:13px;">
        ${
          allDone
            ? '<strong>NETWORK RESTORED</strong> — Red bypass cable corrected and C2 stream blocked on Firewall. Vault Console (SRV-VAULT-01) UNLOCKED!'
            : '<strong>NETWORK DEGRADED</strong> — Fix the misrouted Red rack cable and configure the Firewall DENY rule to restore core routing.'
        }
      </div>

      <div class="patch-links-row">
        <span class="subtask-pill ${this.r3CableFixed ? 'done' : 'warn'}">${this.r3CableFixed ? '✓' : '✕'} 1. Red Bypass Cable Fixed</span>
        <span class="subtask-pill ${this.r3FirewallFixed ? 'done' : 'warn'}">${this.r3FirewallFixed ? '✓' : '✕'} 2. Firewall ACL Rule</span>
      </div>

      <table class="net-table">
        <thead><tr><th>Translation / IP</th><th>MAC Address</th><th>Device Identity</th><th>Status</th></tr></thead>
        <tbody>
          ${ROOM3_DATA.routerCrossRef
            .map((r) => {
              const blocked = r.status !== 'VERIFIED' && allDone;
              return `
                <tr>
                  <td>${r.ip}</td>
                  <td>${r.mac}</td>
                  <td>${r.identity}</td>
                  <td class="${r.status === 'VERIFIED' || blocked ? 'badge-allow' : 'badge-deny'}">${
                    blocked ? 'CONTAINED / DROPPED' : r.status
                  }</td>
                </tr>`;
            })
            .join('')}
        </tbody>
      </table>
      ${this.renderRackStrip('r3_router')}
    `;
    this.bindRackStrip();
  }

  renderR3Firewall() {
    this.setHeader('ROOM 3 · EDGE FIREWALL', 'FW-EDGE-01 (10.20.50.254) — ACL Rule Builder');
    const rulesToShow = this.r3FirewallFixed
      ? [
          ...ROOM3_DATA.baseFirewallRules,
          { id: 'FW-409', src: '10.20.40.99', dst: '185.199.110.53', port: '8443', action: 'DENY', note: 'Custom ACL Block Active' },
        ]
      : ROOM3_DATA.baseFirewallRules;

    this.bodyEl.innerHTML = `
      <p style="margin:0;font-size:13px;color:var(--muted);">
        Construct a blocking ACL rule from scratch targeting the rogue host IP, C2 destination, and exfiltration port discovered on Switch <strong>Gi0/7</strong>.
      </p>

      <table class="net-table">
        <thead><tr><th>ID</th><th>Source IP</th><th>Dest IP</th><th>Port</th><th>Action</th></tr></thead>
        <tbody>
          ${rulesToShow
            .map(
              (r) => `
            <tr style="${r.id === 'FW-409' ? 'background:rgba(16,185,129,0.14);' : ''}">
              <td><strong>${r.id}</strong></td>
              <td>${r.src}</td>
              <td>${r.dst}</td>
              <td>${r.port}</td>
              <td class="${r.action === 'ALLOW' ? 'badge-allow' : 'badge-deny'}">${r.action}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>

      ${
        this.r3FirewallFixed
          ? `<div class="feedback-msg ok">FIREWALL HOLE SEALED (FW-409 DENY 10.20.40.99 → 185.199.110.53:8443) · Fragment: <strong>${ROOM3_DATA.fragments.firewall}</strong></div>`
          : `
        <form id="fw-builder-form" class="fw-builder-grid">
          <div class="fw-field">
            <label for="fw-src">Source IP</label>
            <select id="fw-src" class="fw-select">
              ${ROOM3_DATA.firewallOptions.sources
                .map((o) => `<option value="${o.value}" ${this.fwDraft.src === o.value ? 'selected' : ''}>${o.label}</option>`)
                .join('')}
            </select>
          </div>
          <div class="fw-field">
            <label for="fw-dst">Destination IP</label>
            <select id="fw-dst" class="fw-select">
              ${ROOM3_DATA.firewallOptions.destinations
                .map((o) => `<option value="${o.value}" ${this.fwDraft.dst === o.value ? 'selected' : ''}>${o.label}</option>`)
                .join('')}
            </select>
          </div>
          <div class="fw-field">
            <label for="fw-port">Port</label>
            <select id="fw-port" class="fw-select">
              ${ROOM3_DATA.firewallOptions.ports
                .map((p) => `<option value="${p}" ${this.fwDraft.port === p ? 'selected' : ''}>${p}</option>`)
                .join('')}
            </select>
          </div>
          <div class="fw-field">
            <label for="fw-action">Action</label>
            <select id="fw-action" class="fw-select">
              ${ROOM3_DATA.firewallOptions.actions
                .map((a) => `<option value="${a}" ${this.fwDraft.action === a ? 'selected' : ''}>${a}</option>`)
                .join('')}
            </select>
          </div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px;align-items:center;">
            <button type="submit" class="btn-primary">Deploy Firewall Rule</button>
          </div>
        </form>
        <div id="fw-builder-fb" class="feedback-msg hidden"></div>
      `
      }
      ${this.renderRackStrip('r3_firewall')}
    `;

    const fwForm = this.bodyEl.querySelector('#fw-builder-form');
    if (fwForm) {
      const sEl = this.bodyEl.querySelector('#fw-src');
      const dEl = this.bodyEl.querySelector('#fw-dst');
      const pEl = this.bodyEl.querySelector('#fw-port');
      const aEl = this.bodyEl.querySelector('#fw-action');
      const fb = this.bodyEl.querySelector('#fw-builder-fb');

      [sEl, dEl, pEl, aEl].forEach((el) =>
        el.addEventListener('change', () => {
          this.fwDraft = { src: sEl.value, dst: dEl.value, port: pEl.value, action: aEl.value };
        })
      );

      fwForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const isCorrect =
          sEl.value === ROOM3_DATA.rogueIp &&
          dEl.value === ROOM3_DATA.c2Ip &&
          pEl.value === '8443' &&
          aEl.value === 'DENY';

        fb.classList.remove('hidden', 'err', 'ok');
        if (isCorrect) {
          sfx.success();
          this.r3FirewallFixed = true;
          this.cb.onClueDiscovered(`R3 Firewall Frag: ${ROOM3_DATA.fragments.firewall}`);
          this.cb.onR3UnitFixed?.('r3_firewall', true);
          this.renderR3Firewall();
        } else {
          sfx.alert();
          const modalCard = this.overlay.querySelector('.modal-card');
          modalCard?.classList.remove('intrusion-flash');
          void modalCard?.offsetWidth;
          modalCard?.classList.add('intrusion-flash');
          fb.classList.add('err');
          fb.textContent =
            'INTRUSION ALERT: Exfiltration still leaking! Mirror Switch Port Gi0/7 to verify the exact Rogue Source IP, C2 Destination IP, Port 8443, and Action = DENY.';
        }
      });
    }

    this.bindRackStrip();
  }

  renderR3Server(state) {
    this.setHeader('ROOM 3 · VAULT SERVER CONSOLE', 'SRV-VAULT-01 (10.20.50.10)');
    const allReady = this.isR3AllFixed();
    if (allReady) this.cb.onR3UnitFixed?.('r3_server', true);

    this.bodyEl.innerHTML = `
      <div class="patch-links-row">
        <span class="subtask-pill ${this.r3CableFixed ? 'done' : 'warn'}">${this.r3CableFixed ? '✓' : 'LOCKED'} Red Bypass Cable Fixed ${this.r3CableFixed ? `(${ROOM3_DATA.fragments.cable})` : ''}</span>
        <span class="subtask-pill ${this.r3FirewallFixed ? 'done' : 'warn'}">${this.r3FirewallFixed ? '✓' : 'LOCKED'} Firewall ACL ${this.r3FirewallFixed ? `(${ROOM3_DATA.fragments.firewall})` : ''}</span>
      </div>

      ${
        !allReady
          ? `
        <div class="feedback-msg err">
          <strong>SERVER CONSOLE LOCKED</strong> — Reconnect the misrouted Red rack cable to <code>FW-IN</code> and build the Firewall DENY rule to unlock final flag entry.
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${!this.r3CableFixed ? `<button type="button" class="btn-primary btn-sm" data-rackjump="r3_patch">Fix Red Cable (3D) →</button>` : ''}
          ${!this.r3FirewallFixed ? `<button type="button" class="btn-primary btn-sm" data-rackjump="r3_firewall">Configure Firewall →</button>` : ''}
        </div>
      `
          : state.exitUnlocked
          ? `<div class="feedback-msg ok">BACKDOOR NEUTRALIZED · Walk to the glowing Exit Door and open it to claim your flag!</div>`
          : `
        <p style="margin:0;font-size:13px;color:var(--muted);">
          Both rack gates passed! Combine the fragments from Room 1, Room 2, and Room 3:
        </p>
        <div class="code-block">FORMAT: JUSTICE-LEAGUE{&lt;R1&gt;_&lt;R2&gt;_&lt;CABLE&gt;_&lt;FIREWALL&gt;}</div>
        <form id="r3-flag-form" class="answer-box">
          <label for="r3-flag-in" style="font-size:12px;font-weight:600;">Enter Combined Flag</label>
          <div class="answer-row">
            <input id="r3-flag-in" class="text-input" type="text" placeholder="JUSTICE-LEAGUE{...}" autocomplete="off" />
            <button type="submit" class="btn-primary">Execute Override</button>
          </div>
          <div id="r3-flag-fb" class="feedback-msg hidden"></div>
        </form>
      `
      }
      ${this.renderRackStrip('r3_server')}
    `;

    this.bindRackStrip();

    const form = this.bodyEl.querySelector('#r3-flag-form');
    if (form) {
      const input = this.bodyEl.querySelector('#r3-flag-in');
      const fb = this.bodyEl.querySelector('#r3-flag-fb');
      input.focus();
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const ok = await verifyHashedAnswer(input.value, ANSWER_HASHES.r3_flag, { caseSensitive: true });
        fb.classList.remove('hidden', 'err', 'ok');
        if (ok) {
          sfx.success();
          fb.classList.add('ok');
          fb.textContent = 'OVERRIDE ACCEPTED · Exit Door illuminated!';
          setTimeout(() => this.cb.onSolveRoom3(), 550);
        } else {
          sfx.error();
          fb.classList.add('err');
          fb.textContent = 'Invalid flag. Combine R1 (BR3ACH), R2 (PR0T0C0L), and R3 (C0R3, N3TW0RK).';
        }
      });
    }
  }

  renderExitDoor(state) {
    this.setHeader('ROOM 3 · COMPANY EXIT DOOR', 'Emergency Exit Plaque');
    if (!state.exitUnlocked) {
      this.bodyEl.innerHTML = `<div class="feedback-msg err">EXIT LOCKED — Fix the Red cable + Firewall ACL and submit the combined flag on SRV-VAULT-01 first.</div>`;
      return;
    }
    this.bodyEl.innerHTML = `
      <div class="answer-box" style="border-color:rgba(16,185,129,0.55);background:rgba(16,185,129,0.09);text-align:center;">
        <div style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:var(--success);margin-bottom:10px;">
          BACKDOOR CONTAINED · EXIT DOOR ILLUMINATED
        </div>
        <button type="button" id="open-final-exit" class="btn-primary btn-lg">[ OPEN EXIT DOOR ]</button>
      </div>
    `;
    this.bodyEl.querySelector('#open-final-exit').addEventListener('click', () => {
      sfx.success();
      this.cb.onOpenExitDoor();
    });
  }

  renderRackStrip(activeId) {
    const items = [
      ['r3_diagram', 'Wall Screen'],
      ['r3_patch', 'Fix Red Cable (3D)'],
      ['r3_switch', 'Switch Mirror'],
      ['r3_firewall', 'Firewall ACL'],
      ['r3_router', 'Router Status'],
      ['r3_server', 'Server Console'],
    ];
    return `
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${items
          .map(
            ([id, label]) =>
              `<button type="button" class="hotspot-pill ${id === activeId ? 'recommended' : ''}" data-rackjump="${id}">${label}</button>`
          )
          .join('')}
      </div>
    `;
  }

  bindRackStrip() {
    this.bodyEl.querySelectorAll('[data-rackjump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.cb.onSwitchTarget(btn.dataset.rackjump);
      });
    });
  }

  showHintModal(roomNum) {
    const hints = ROOM_HINTS[Math.min(3, roomNum)] || ROOM_HINTS[1];
    this.storyOverlay.classList.remove('hidden');
    this.storyCard.innerHTML = `
      <h2 style="margin:0 0 12px;font-size:18px;">Room ${Math.min(3, roomNum)} Hints</h2>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;">
        ${hints
          .map(
            (h, idx) => `
          <div style="padding:12px 14px;border-radius:8px;border:1px solid var(--border);background:var(--surface-alt);">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:13px;color:var(--text);">Hint ${idx + 1}</strong>
              <button type="button" class="btn-amber btn-sm" data-reveal-hint="${idx}">Reveal</button>
            </div>
            <div id="hint-text-${idx}" class="hidden" style="margin-top:8px;font-size:13px;color:var(--warning);font-weight:500;">${escapeHtml(h)}</div>
          </div>
        `
          )
          .join('')}
      </div>
      <div style="text-align:right;">
        <button type="button" id="close-story-btn" class="btn-secondary">Return</button>
      </div>
    `;
    this.storyCard.querySelectorAll('[data-reveal-hint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        this.storyCard.querySelector(`#hint-text-${btn.dataset.revealHint}`)?.classList.remove('hidden');
        btn.disabled = true;
        btn.textContent = 'Revealed';
        this.cb.onHintUsed();
      });
    });
    this.storyCard.querySelector('#close-story-btn')?.addEventListener('click', () => {
      sfx.click();
      this.storyOverlay.classList.add('hidden');
    });
  }

  showMissionComplete(state) {
    sfx.success();
    const elapsed = Math.max(1, 900 - state.secondsRemaining);
    const score = calculateScore({
      secondsRemaining: state.secondsRemaining,
      hintsUsed: state.hintsUsed,
      challengesSolved: 3,
    });
    this.storyOverlay.classList.remove('hidden');
    this.storyCard.innerHTML = `
      <h2 style="margin:0 0 8px;font-family:var(--font-display);font-size:22px;color:var(--text);">ESCAPED WITH FINAL FLAG</h2>
      <div class="code-block" style="border-color:var(--success);color:#86efac;font-size:16px;text-align:center;margin:16px 0;">
        ${FINAL_FLAG}
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">Completion Time</div><div class="stat-value">${formatTimeMMSS(elapsed)}</div></div>
        <div class="stat-card"><div class="stat-label">Rooms Cleared</div><div class="stat-value">3 / 3</div></div>
        <div class="stat-card"><div class="stat-label">Hints Used</div><div class="stat-value">${state.hintsUsed}</div></div>
        <div class="stat-card"><div class="stat-label">Final Score</div><div class="stat-value" style="color:var(--success);">${score}</div></div>
      </div>
      <div style="text-align:right;">
        <button type="button" id="replay-mission-btn" class="btn-primary">Play Again</button>
      </div>
    `;
    this.cb.onMissionCompleted();
    this.storyCard.querySelector('#replay-mission-btn').addEventListener('click', () => {
      sfx.click();
      this.storyOverlay.classList.add('hidden');
      this.cb.onReplay();
    });
  }

  showTimeExpired() {
    sfx.alert();
    this.close();
    this.storyOverlay.classList.remove('hidden');
    this.storyCard.innerHTML = `
      <h2 style="margin:0 0 10px;font-family:var(--font-mono);">TIME EXPIRED</h2>
      <p style="margin:0 0 20px;font-size:14px;color:var(--muted);">Time ran out before all 3 rooms were contained.</p>
      <div style="text-align:right;">
        <button type="button" id="retry-btn" class="btn-primary">Try Again</button>
      </div>
    `;
    this.storyCard.querySelector('#retry-btn').addEventListener('click', () => {
      sfx.click();
      this.storyOverlay.classList.add('hidden');
      this.cb.onReplay();
    });
  }
}

function svgNode(x, y, w, h, title, sub, color, jumpTarget = '') {
  return `
    <g ${jumpTarget ? `data-svgjump="${jumpTarget}" style="cursor:pointer;"` : ''}>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#1e293b" stroke="${color}" stroke-width="2" />
      <rect x="${x}" y="${y}" width="${w}" height="18" rx="4" fill="${color}" />
      <text x="${x + 8}" y="${y + 13}" fill="#ffffff" font-size="10" font-weight="bold">${title}</text>
      <text x="${x + 8}" y="${y + 34}" fill="#e2e8f0" font-size="10">${sub}</text>
    </g>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
