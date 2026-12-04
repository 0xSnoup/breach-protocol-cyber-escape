import * as THREE from 'three';

function makeCanvas(w, h, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCarpetTexture(baseHex = [28, 35, 48]) {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${baseHex[0]},${baseHex[1]},${baseHex[2]})`;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const shade = ((x + y) % 8 === 0 ? 5 : -4) + Math.sin(x * 0.7 + y * 0.3) * 3;
        ctx.fillStyle = `rgb(${Math.max(0, baseHex[0] + shade)},${Math.max(0, baseHex[1] + shade)},${Math.max(0, baseHex[2] + shade)})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
  });
}

export function createWoodTexture() {
  return makeCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6f4e37';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = `rgba(42, 24, 14, ${0.12 + 0.08 * Math.sin(y * 0.23)})`;
      ctx.fillRect(0, y, w, 2);
    }
  });
}

export function createWindowsScreenTexture(unlocked = false) {
  return makeCanvas(512, 320, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, 260);
    grad.addColorStop(0, '#2563eb');
    grad.addColorStop(0.55, '#1e3a8a');
    grad.addColorStop(1, '#091124');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Windows 11 Bloom petals motif
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.46, 110, 62, 0.3, 0, Math.PI * 2);
    ctx.fill();

    if (!unlocked) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(w / 2, 110, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('e.kamel', w / 2, 172);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '12px sans-serif';
      ctx.fillText('Windows 11 · Locked', w / 2, 198);
    } else {
      // Centered Windows 11 frosted taskbar
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(0, h - 34, w, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(w / 2 - 44, h - 25, 16, 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(w / 2 - 16, h - 25, 16, 16);
      ctx.fillRect(w / 2 + 12, h - 25, 16, 16);
      // Desktop shortcut icons
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(24, 28, 34, 28);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(24, 78, 34, 28);
    }
  });
}

export function createLinuxScreenTexture(unlocked = false) {
  return makeCanvas(512, 320, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#050810');
    grad.addColorStop(1, '#0b182e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Kali top panel
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(unlocked ? 'Kali · sysadmin@10.20.40.12' : 'Kali Linux · IT-LIN-02', 12, 16);

    if (!unlocked) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, 118, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('sysadmin', w / 2, 180);
    } else {
      ctx.fillStyle = '#070b12';
      ctx.fillRect(54, 44, 412, 234);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(54, 44, 412, 234);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '13px monospace';
      ctx.fillText('sysadmin@kali:~$ _', 70, 80);
    }
  });
}

export function createWhiteboardTexture() {
  return makeCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('IT DEPT — NOTES', 24, 48);

    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('IT-LIN-02', 24, 108);
    ctx.fillText('sysadmin / RootKit42?', 24, 144);

    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('Subnet: 10.20.40.x', 24, 210);
  });
}

export function createServerTopologyScreenTexture() {
  return makeCanvas(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#07101f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('NEXORA CORE TOPOLOGY — RACK CABLING & EGRESS MONITOR', 28, 44);

    const drawBox = (x, y, bw, bh, title, sub, col) => {
      ctx.fillStyle = '#0f1d33';
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, bw, bh);
      ctx.fillStyle = col;
      ctx.fillRect(x, y, bw, 26);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(title, x + 10, y + 18);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '13px monospace';
      ctx.fillText(sub, x + 10, y + 48);
    };

    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(210, 128);
    ctx.lineTo(210, 385);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('PATCH-A -> SW-IN   [WHITE · OK]', 375, 148);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('SW-OUT  -> FW-IN   [FIX RED CABLE!]', 375, 236);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('FW-OUT  -> RTR-IN  [WHITE · OK]', 375, 324);
    ctx.fillStyle = '#fda4af';
    ctx.fillText('(!) UNPLUG RED CABLE FROM RTR-BYPASS', 375, 392);

    drawBox(55, 72, 305, 62, 'PATCH PANEL (U4)', 'PATCH-A · White Trunk OK', '#38bdf8');
    drawBox(55, 160, 305, 62, 'SWITCH · SW-DIST-01', 'SW-IN (OK) | SW-OUT -> MOVE RED!', '#2563eb');
    drawBox(55, 248, 305, 62, 'FIREWALL · FW-EDGE-01', 'FW-IN (EMPTY!) | FW-OUT (OK)', '#e11d48');
    drawBox(55, 336, 305, 62, 'ROUTER · RTR-CORE-01', 'RTR-IN (OK) | [X] RTR-BYPASS', '#8b5cf6');

    drawBox(665, 72, 325, 62, 'SWITCH SPAN MONITOR', 'Inspect port traffic -> Firewall ACL', '#0284c7');
    drawBox(665, 160, 325, 66, 'PORT Gi0/7 · MAC :09:99 [!]', 'Mirror Gi0/7 to get hostile IP & port', '#f59e0b');
    drawBox(665, 250, 325, 66, 'FIREWALL · FW-EDGE-01', 'Deploy DENY rule closing C2 stream', '#e11d48');
    drawBox(665, 340, 325, 62, 'SRV-VAULT-01 (.50.10)', 'Unlocks once Red Cable + FW fixed', '#10b981');
  });
}

export function createRackPanelTexture(title, ip, accentColor, portsCount = 10) {
  return makeCanvas(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = accentColor;
    ctx.fillRect(10, 14, 6, h - 28);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(title, 26, 36);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px monospace';
    ctx.fillText(ip, 26, 62);

    const startX = 270;
    for (let i = 0; i < portsCount; i++) {
      const px = startX + i * 22;
      ctx.fillStyle = '#020617';
      ctx.fillRect(px, 26, 15, 22);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.strokeRect(px, 26, 15, 22);
      ctx.fillStyle = i % 3 === 0 ? '#10b981' : '#f59e0b';
      ctx.fillRect(px + 3, 54, 9, 4);
    }
  });
}

export function createStickyNoteTexture(line1, line2) {
  return makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(line1, 10, 52);
    ctx.font = '13px monospace';
    ctx.fillText(line2, 10, 82);
  });
}

export function createWhiteConcreteTexture() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    // Modern architectural off-white concrete facade base
    ctx.fillStyle = '#e7eaee';
    ctx.fillRect(0, 0, w, h);

    // Subtle mineral mottling & trowel variation
    for (let i = 0; i < 1800; i++) {
      const x = (i * 73) % w;
      const y = ((i * 137) + Math.floor(i / 7) * 19) % h;
      const r = 2 + (i % 7);
      const tone = i % 2 === 0 ? 'rgba(203, 213, 225, 0.22)' : 'rgba(255, 255, 255, 0.28)';
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, r, r);
    }

    // Fine concrete pores
    ctx.fillStyle = 'rgba(100, 116, 139, 0.16)';
    for (let i = 0; i < 420; i++) {
      const x = (i * 197 + 13) % w;
      const y = (i * 263 + 29) % h;
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    // Seamless modern facade architectural panel joints (2x2 grid per tile)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Subtle highlight edge beside joints
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 + 2, 0);
    ctx.lineTo(w / 2 + 2, h);
    ctx.moveTo(0, h / 2 + 2);
    ctx.lineTo(w, h / 2 + 2);
    ctx.stroke();

    // Formwork tie-rod recesses in each panel corner
    const drawTie = (cx, cy) => {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(cx + 1, cy + 1, 2, 0, Math.PI * 2);
      ctx.fill();
    };
    [32, w / 2 - 32, w / 2 + 32, w - 32].forEach((tx) => {
      [32, h / 2 - 32, h / 2 + 32, h - 32].forEach((ty) => drawTie(tx, ty));
    });
  });
}

export function createOldParquetTexture() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4e3522';
    ctx.fillRect(0, 0, w, h);

    // Classic aged basket-weave / square-grid parquet blocks (4x4 tiles per repeat)
    const blockSize = w / 4; // 128px
    const planksPerBlock = 4;
    const plankThick = blockSize / planksPerBlock; // 32px
    const woodTones = ['#6f4b30', '#634128', '#7a5436', '#5a3a22', '#6a472c'];

    for (let by = 0; by < 4; by++) {
      for (let bx = 0; bx < 4; bx++) {
        const horizontal = (bx + by) % 2 === 0;
        const ox = bx * blockSize;
        const oy = by * blockSize;

        for (let p = 0; p < planksPerBlock; p++) {
          const idx = (bx * 5 + by * 3 + p * 7) % woodTones.length;
          ctx.fillStyle = woodTones[idx];
          const px = horizontal ? ox : ox + p * plankThick;
          const py = horizontal ? oy + p * plankThick : oy;
          const pw = horizontal ? blockSize : plankThick;
          const ph = horizontal ? plankThick : blockSize;
          ctx.fillRect(px, py, pw, ph);

          // Fine wood grain lines & aged patina streaks along plank length
          for (let g = 3; g < plankThick - 2; g += 5) {
            ctx.fillStyle = g % 2 === 0 ? 'rgba(34, 18, 9, 0.16)' : 'rgba(180, 130, 82, 0.08)';
            if (horizontal) {
              ctx.fillRect(px + 2, py + g, pw - 4, 1.5);
            } else {
              ctx.fillRect(px + g, py + 2, 1.5, ph - 4);
            }
          }

          // Darkened aged plank seam
          ctx.strokeStyle = 'rgba(22, 12, 6, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
        }
      }
    }

    // Subtle vintage surface wear & sheen variation
    for (let i = 0; i < 260; i++) {
      const sx = (i * 179) % w;
      const sy = (i * 227) % h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(28, 16, 8, 0.12)' : 'rgba(196, 152, 102, 0.06)';
      ctx.fillRect(sx, sy, 6 + (i % 10), 2);
    }
  });
}

export function createSmartphoneScreenTexture() {
  return makeCanvas(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1e293b');
    grad.addColorStop(1, '#09111e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Status bar & Dynamic notch
    ctx.fillStyle = '#020617';
    ctx.fillRect(w / 2 - 40, 12, 80, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('22:18', 22, 27);
    ctx.fillText('5G', w - 48, 27);

    // ROT Utility Widget preview card
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.fillRect(22, 74, w - 44, 158);
    ctx.strokeRect(22, 74, w - 44, 158);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('CIPHERNOTE', 36, 106);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('ROT-N TOOL', 36, 138);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px monospace';
    ctx.fillText('A -> Z  (+/- N)', 36, 168);
    ctx.fillStyle = '#10b981';
    ctx.fillText('READY · TAP', 36, 204);

    // Quick App Dock
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(20, h - 88, w - 40, 62);
    ['#38bdf8', '#f59e0b', '#10b981'].forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(42 + i * 64, h - 72, 42, 34);
    });
  });
}

export function createNocFloorTileTexture() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#151c27';
    ctx.fillRect(0, 0, w, h);

    // 2x2 raised anti-static control room tiles per repeat
    const tile = w / 2;
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const ox = tx * tile;
        const oy = ty * tile;
        ctx.fillStyle = (tx + ty) % 2 === 0 ? '#18202c' : '#141b25';
        ctx.fillRect(ox + 2, oy + 2, tile - 4, tile - 4);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox + 1, oy + 1, tile - 2, tile - 2);
      }
    }

    // Fine anti-static micro-speckle
    for (let i = 0; i < 240; i++) {
      const px = (i * 97) % w;
      const py = (i * 151) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.09)' : 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(px, py, 2, 2);
    }
  });
}

export function createCctvGridTexture() {
  return makeCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#050911';
    ctx.fillRect(0, 0, w, h);

    const cams = [
      { title: 'CAM-01 · FINANCE SUITE', x: 10, y: 10, status: 'REC ●' },
      { title: 'CAM-02 · MAIN CORRIDOR', x: 261, y: 10, status: 'REC ●' },
      { title: 'CAM-03 · SERVER AIRLOCK', x: 10, y: 165, status: 'MOTION!' },
      { title: 'CAM-04 · REAR FIRE EXIT', x: 261, y: 165, status: 'REC ●' },
    ];
    const cw = 241;
    const ch = 145;

    cams.forEach((c, idx) => {
      const grad = ctx.createLinearGradient(c.x, c.y, c.x + cw, c.y + ch);
      grad.addColorStop(0, '#0c1624');
      grad.addColorStop(1, '#142438');
      ctx.fillStyle = grad;
      ctx.fillRect(c.x, c.y, cw, ch);

      // Stylized architectural silhouette inside CCTV frame
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(c.x + 28, c.y + 42, 68, 72);
      ctx.fillRect(c.x + 124, c.y + 54, 82, 60);
      ctx.strokeStyle = idx === 2 ? 'rgba(245, 158, 11, 0.45)' : 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(c.x + 1, c.y + 1, cw - 2, ch - 2);

      // Scanlines
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      for (let sy = c.y + 4; sy < c.y + ch; sy += 6) {
        ctx.fillRect(c.x, sy, cw, 1);
      }

      // Header overlay
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(c.x, c.y, cw, 22);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(c.title, c.x + 8, c.y + 15);
      ctx.fillStyle = idx === 2 ? '#fbbf24' : '#ef4444';
      ctx.fillText(c.status, c.x + cw - 52, c.y + 15);
    });
  });
}

export function createNocTelemetryTexture() {
  return makeCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#060c18';
    ctx.fillRect(0, 0, w, h);

    // Top banner
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('NEXORA NOC // REAL-TIME INTRUSION TELEMETRY', 14, 22);

    // Bandwidth / Packet spike waveform chart
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.strokeRect(14, 46, 300, 124);
    ctx.beginPath();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 30; i++) {
      const px = 20 + i * 9.5;
      const py = 135 - Math.abs(Math.sin(i * 0.55) * 44) - (i > 18 && i < 25 ? 36 : 0);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Threat meter card
    ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
    ctx.strokeStyle = '#e11d48';
    ctx.fillRect(328, 46, 170, 124);
    ctx.strokeRect(328, 46, 170, 124);
    ctx.fillStyle = '#fda4af';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('SOC ALERT: HIGH', 342, 72);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '11px monospace';
    ctx.fillText('VLAN 40 PIVOT', 342, 100);
    ctx.fillText('SUBNET: 10.20.40/24', 342, 122);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('PORT Gi0/7 FLAGGED', 342, 148);

    // Bottom node health bars
    const nodes = [
      { label: 'FIN-WS-01', pct: 0.72, col: '#38bdf8' },
      { label: 'IT-LIN-02', pct: 0.9, col: '#10b981' },
      { label: 'FTP-DROP (.21)', pct: 0.45, col: '#f59e0b' },
      { label: 'BASTION (.34)', pct: 0.85, col: '#e11d48' },
    ];
    nodes.forEach((n, idx) => {
      const ny = 192 + idx * 28;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px monospace';
      ctx.fillText(n.label, 16, ny + 12);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(150, ny + 2, 340, 12);
      ctx.fillStyle = n.col;
      ctx.fillRect(150, ny + 2, Math.floor(340 * n.pct), 12);
    });
  });
}

export function createGridBumpTexture(cells = 4, contrast = 95) {
  const tex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, w, h);
    const step = w / cells;
    ctx.strokeStyle = `rgb(${200 - contrast},${200 - contrast},${200 - contrast})`;
    ctx.lineWidth = 3;
    for (let i = 0; i <= cells; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
    for (let i = 0; i < 320; i++) {
      const gx = (i * 89) % w;
      const gy = (i * 131) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(60,60,60,0.12)';
      ctx.fillRect(gx, gy, 3, 3);
    }
  });
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createColdAisleGrateTexture() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    for (let y = 12; y < h - 10; y += 16) {
      for (let x = 12; x < w - 10; x += 24) {
        ctx.fillStyle = '#020617';
        ctx.fillRect(x, y, 16, 8);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.fillRect(x, y, 16, 2);
      }
    }
  });
}

export function createFinanceArtTexture() {
  return makeCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('NEXORA TREASURY · Q4 RESERVE METRICS', 34, 52);
    ctx.fillStyle = '#64748b';
    ctx.font = '13px monospace';
    ctx.fillText('ZERO-TRUST LEDGER & PHYSICAL AUDIT', 34, 76);

    const bars = [
      { h: 120, col: '#0284c7', lbl: 'Q1' },
      { h: 145, col: '#0ea5e9', lbl: 'Q2' },
      { h: 165, col: '#10b981', lbl: 'Q3' },
      { h: 190, col: '#2563eb', lbl: 'Q4' },
    ];
    bars.forEach((b, i) => {
      const bx = 56 + i * 108;
      ctx.fillStyle = b.col;
      ctx.fillRect(bx, 276 - b.h, 58, b.h);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(b.lbl, bx + 18, 296);
    });
  });
}

export function createDoorHeaderSignTexture(label, accentHex = '#38bdf8') {
  return makeCanvas(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#070c16';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, w / 2, 57);
  });
}
