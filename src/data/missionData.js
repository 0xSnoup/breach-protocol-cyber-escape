export const ANSWER_HASHES = {
  r1_pc: '34e94d7fac7276a1ebf5f7384f4d72bc7f91a522557e290da59ae03f21e9ce3a', // Escrow2026!
  r1_portal: 'defd2548931f1a249b0bc021ab3d9f7d9347d2ba91aaadcb194157ca3e4b28c1', // FinAudit#94
  r1_door: 'f2fd9758b3ea2bb01f4ff43ec7985b539f6d0de35852e715bf44e2cf3d72daa0', // BR3ACH
  r2_pc: 'b0d386556cc2ffae81b3ce2abdb24abceec384fc94d0ebf36bf49b423951bc9e', // RootKit42?
  r2_ssh: 'c8e3f70a36feb5fef4ae80cebab61a37efcf6c83c7a34e02ed3dd8b27076b7ca', // Bastion#2026
  r2_door: '20c34b035f2866fe68b753298a1541401969df965813584ec2fc52e394a99e03', // PR0T0C0L
  r3_flag: '36913032562be53478144b7a9663b84ca1abded62d038c526b3c394e59fc3202', // JUSTICE-LEAGUE{BR3ACH_PR0T0C0L_C0R3_N3TW0RK}
};

export const FINAL_FLAG = 'JUSTICE-LEAGUE{BR3ACH_PR0T0C0L_C0R3_N3TW0RK}';

export const ROOM_HINTS = {
  1: [
    'Search the Finance desk area (Trashcan, Drawer, CR7 Money Counter) and decode the Caesar ROT-7 login with the Smartphone.',
    'Once inside Windows 11, check Notepad memos and sign into the Finance Portal at http://finance.corp.local/ledger?emp_id=104.',
    'Test the Finance Portal URL for IDOR by switching emp_id=104 to IT Operations Manager emp_id=101.',
  ],
  2: [
    'Check the IT Whiteboard for sysadmin login credentials to unlock the Kali Desktop.',
    'Open Ghidra / IDA on Kali Desktop, inspect check_login() in nexora_ops for the hardcoded strcmp() login, then unlock NexoraOps App.',
    'Use the internal host diagram inside NexoraOps to run nmap, ftp (10.20.40.21), and ssh (10.20.40.34) for auth_audit.log.',
  ],
  3: [
    'Look at the rack front cables: two valid cables are White, and ONE sabotaged cable is Red (routed into RTR-BYPASS).',
    'Unplug the Red cable from RTR-BYPASS and plug it into FW-IN per the Wall Diagram, then mirror Switch Gi0/7 to find 10.20.40.99 -> 185.199.110.53:8443.',
    'Build the Firewall DENY rule targeting 10.20.40.99 -> 185.199.110.53 port 8443, then assemble the flag on SRV-VAULT-01.',
  ],
};

export function caesarShift(text, shift) {
  const n = ((Number(shift) || 0) % 26 + 26) % 26;
  return String(text).replace(/[a-zA-Z]/g, (ch) => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + n) % 26) + base);
  });
}

// ================= ROOM 1: FINANCE OFFICE =================
export const ROOM1_DATA = {
  trashNote: `[TORN PAPER — FINANCE BIN]
Cipher: Caesar (ROT-7)
Shift: +7 (decrypt with -7)`,
  drawerNote: `FINANCE WORKSTATION — BACKUP
User: e.kamel
Pass (Caesar ROT-7): Lzjyvd2026!`,
  drawerCipher: 'Lzjyvd2026!',
  windowsCredsFile: `INTERNAL FINANCE PORTAL
URL: http://finance.corp.local/ledger?emp_id=104
User: e.kamel
Pass: FinAudit#94`,
  windowsRotMemo: `ENCRYPTED SECURITY MEMO (CAESAR ROT-5)
${caesarShift('Check employee profile emp_id=101 on Finance Portal for IT door code.', 5)}`,
  recycleNote: `Old Q3 Memo (Discarded)
Reminder: Portal user profiles are accessed sequentially via ?emp_id=101..106.`,
  safePin: '4820',
  safeAuditNote: `[FINANCE VAULT BACKUP CARD]
Treasury Portal: http://finance.corp.local/ledger?emp_id=104
Owner: e.kamel (#104) | IT Ops Manager Override: emp_id=101`,
  portalProfiles: {
    101: {
      name: 'm.benali',
      role: 'IT Operations Lead (RESTRICTED)',
      dept: 'IT Infrastructure · Clearance Level 4',
      account: 'IT-Infra-Reserve',
      balance: '$118,000',
      secret: 'IT Spare Access Passcode: BR3ACH',
    },
    102: {
      name: 's.mansour',
      role: 'Payroll Specialist',
      dept: 'Human Resources',
      account: 'Payroll-Q4',
      balance: '$210,000',
      secret: null,
    },
    103: {
      name: 'r.taleb',
      role: 'Procurement Officer',
      dept: 'Vendor Ops',
      account: 'Vendors-2026',
      balance: '$64,200',
      secret: null,
    },
    104: {
      name: 'e.kamel',
      role: 'Finance Analyst (Current Session)',
      dept: 'Corporate Finance',
      account: 'Ops-Escrow-01',
      balance: '$420,500',
      secret: null,
    },
  },
};

// ================= ROOM 2: IT DEPARTMENT =================
export const ROOM2_DATA = {
  whiteboardText: `IT-LIN-02
sysadmin / RootKit42?

- Check subnet 10.20.40.x`,
  cabinetNote: `ASSET TAG #IT-LIN-02
OS: Kali Linux 2024.3
NIC: eth0 (Corp IT VLAN)`,
  cabinetUsbReport: `[CONFISCATED EVIDENCE — BAY 02]
Device: Sandisk-Pro MODIFIED (VID_DEAD:PID_0999)
Last Host: GHOST-NODE (10.20.40.99 / MAC DE:AD:BE:EF:09:99)
Trace: Attempted lateral pivot via VLAN 40 (.21 FTP -> .34 Bastion).`,
  reBinary: {
    name: 'nexora_ops.elf',
    path: '/home/sysadmin/apps/nexora_ops',
    user: 'ops_admin',
    pass: 'N0c#V4ult26',
    cCode: `// Decompiled by Ghidra-Lite :: /home/sysadmin/apps/nexora_ops
#include <string.h>

int check_login(const char *username, const char *password) {
    // Hardcoded emergency operator override
    if (strcmp(username, "ops_admin") == 0 &&
        strcmp(password, "N0c#V4ult26") == 0) {
        load_internal_topology();
        return 1; // ACCESS GRANTED
    }
    return 0; // DENIED
}`,
    asmLines: `00401180 <check_login>:
  401184:  lea    rsi, [rip+0x2010]   # "ops_admin"
  40118b:  call   strcmp@PLT
  401190:  test   eax, eax
  401192:  jne    4011b2 <deny>
  401198:  lea    rsi, [rip+0x2024]   # "N0c#V4ult26"
  40119f:  call   strcmp@PLT
  4011a4:  test   eax, eax
  4011a6:  jne    4011b2 <deny>
  4011a8:  call   load_internal_topology`,
  },
  cctvFeeds: [
    { cam: 'CAM-01 · Finance Suite', time: '22:09:44', event: 'e.kamel exited desk; CR7 counter batch #4820 completed.' },
    { cam: 'CAM-02 · Main Corridor', time: '22:12:18', event: 'Unidentified hoodie entered IT/NOC carrying red patch cord.' },
    { cam: 'CAM-03 · Server Airlock [!]', time: '22:14:09', event: 'ALERT: Unauthorized entry into Room 3 Server Vault (MAC :09:99).' },
    { cam: 'CAM-04 · Rear Fire Exit', time: '22:15:52', event: 'Door forced outward @ 22:15 — intruder fled premise.' },
  ],
};

// ================= ROOM 3: SERVER ROOM =================
export const ROOM3_DATA = {
  rogueIp: '10.20.40.99',
  c2Ip: '185.199.110.53',
  roguePort: 'Gi0/7',
  fragments: {
    cable: 'C0R3',
    firewall: 'N3TW0RK',
  },
  switchPorts: [
    { port: 'Gi0/1', desc: 'Finance Office (VLAN 10)', status: 'UP · 1Gbps', rogue: false },
    { port: 'Gi0/2', desc: 'IT / NOC Control (VLAN 40)', status: 'UP · 1Gbps', rogue: false },
    { port: 'Gi0/4', desc: 'Printer / IoT Bus (VLAN 90)', status: 'UP · 100Mbps', rogue: false },
    { port: 'Gi0/7', desc: 'UNASSIGNED (MAC DE:AD:BE:EF:09:99)', status: 'UP · HIGH EGRESS', rogue: true },
    { port: 'Gi0/10', desc: 'SRV-VAULT-01 (10.20.50.10)', status: 'UP · 10Gbps', rogue: false },
  ],
  pcapReadout: `[SPAN MIRROR — PORT Gi0/7]
22:14:28.104 IP 10.20.40.99.51822 > 185.199.110.53.8443: Flags [P.], seq 1:1420, TLSv1.3
22:14:29.018 IP 10.20.40.99.51822 > 185.199.110.53.8443: Flags [P.], length 1420 (48.2 MB)
MAC: DE:AD:BE:EF:09:99 -> C2 Target: 185.199.110.53 · Port: 8443`,
  baseFirewallRules: [
    { id: 'FW-101', src: '10.20.10.0/24', dst: '10.20.50.10', port: '443', action: 'ALLOW', note: 'Finance portal sync' },
    { id: 'FW-104', src: '10.20.40.12', dst: '10.20.40.21', port: '21', action: 'ALLOW', note: 'IT internal FTP' },
    { id: 'FW-108', src: '10.20.40.12', dst: '10.20.40.34', port: '22', action: 'ALLOW', note: 'IT SSH bastion' },
    { id: 'FW-210', src: 'ANY', dst: '10.20.50.10', port: '22', action: 'DENY', note: 'Block external SSH' },
    { id: 'FW-305', src: '10.20.10.0/24', dst: '0.0.0.0/0', port: '80', action: 'DENY', note: 'Block plaintext HTTP' },
  ],
  firewallOptions: {
    sources: [
      { value: 'ANY', label: 'ANY (0.0.0.0/0)' },
      { value: '10.20.10.0/24', label: '10.20.10.0/24 (Finance VLAN 10)' },
      { value: '10.20.40.12', label: '10.20.40.12 (IT-LIN-02)' },
      { value: '10.20.40.99', label: '10.20.40.99 (Rogue Host - Gi0/7)' },
      { value: '10.20.50.10', label: '10.20.50.10 (SRV-VAULT-01)' },
    ],
    destinations: [
      { value: '10.20.40.21', label: '10.20.40.21 (FTP Drop)' },
      { value: '10.20.40.34', label: '10.20.40.34 (SSH Bastion)' },
      { value: '10.20.50.10', label: '10.20.50.10 (Vault Server)' },
      { value: '185.199.110.53', label: '185.199.110.53 (External Host)' },
      { value: '0.0.0.0/0', label: '0.0.0.0/0 (Public WAN)' },
    ],
    ports: ['21', '22', '443', '8443', 'ANY'],
    actions: ['ALLOW', 'DENY'],
  },
  routerCrossRef: [
    { ip: '10.20.40.12', mac: '00:1A:2B:3C:4D:12', identity: 'IT-LIN-02 (Authorized)', status: 'VERIFIED' },
    { ip: '10.20.50.10', mac: '00:1A:2B:3C:50:10', identity: 'SRV-VAULT-01 (Vault Server)', status: 'VERIFIED' },
    { ip: '10.20.40.99 -> 185.199.110.53:8443', mac: 'DE:AD:BE:EF:09:99', identity: 'GHOST-NODE-07 (Port Gi0/7)', status: 'HOSTILE EXFILTRATION' },
  ],
};
