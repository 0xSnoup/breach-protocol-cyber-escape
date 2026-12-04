import { LAPTOP_DATA } from '../data/missionData.js';

const FS_TREE = {
  '/home/j.mansour': {
    type: 'dir',
    children: ['Desktop', 'Downloads', 'Documents'],
  },
  '/home/j.mansour/Desktop': {
    type: 'dir',
    children: ['meeting_notes.txt', 'network_info.txt'],
  },
  '/home/j.mansour/Downloads': {
    type: 'dir',
    children: ['backup_tool.exe', 'encrypted_backup.zip'],
  },
  '/home/j.mansour/Documents': {
    type: 'dir',
    children: ['incident_report.txt', 'employee_notes.txt'],
  },
  '/var': {
    type: 'dir',
    children: ['log'],
  },
  '/var/log': {
    type: 'dir',
    children: ['system.log'],
  },
  '/home/j.mansour/Desktop/meeting_notes.txt': {
    type: 'file',
    content: `Weekly Engineering Sync
- Review Q3 sprint velocity
- Update office badge readers`,
  },
  '/home/j.mansour/Desktop/network_info.txt': {
    type: 'file',
    content: `Workstation: PC-01 (192.168.10.15/24)
Switch: 192.168.10.2 | Firewall: 192.168.10.254 | Router: 192.168.10.1
Intranet Portal: http://intranet.nexora.local`,
  },
  '/home/j.mansour/Downloads/backup_tool.exe': {
    type: 'file',
    content: `[Binary executable — use "strings Downloads/backup_tool.exe" to inspect embedded strings]`,
    strings: LAPTOP_DATA.backupToolStrings,
  },
  '/home/j.mansour/Downloads/encrypted_backup.zip': {
    type: 'file',
    content: `[Corrupted/Decoy ZIP archive — 0 valid entries]`,
  },
  '/home/j.mansour/Documents/incident_report.txt': {
    type: 'file',
    content: `INCIDENT TEMPLATE — NEXORA SOC
Check suspicious executables in Downloads/ and correlate outbound connections against Firewall ACLs.`,
  },
  '/home/j.mansour/Documents/employee_notes.txt': {
    type: 'file',
    content: `Personal Notes (j.mansour):
- Uploaded backup_tool.exe to test transfer to SERVER-01.
- Remember to check transfer records on intranet.nexora.local`,
  },
  '/var/log/system.log': {
    type: 'file',
    content: LAPTOP_DATA.systemLogs.join('\n'),
  },
};

export class SimulatedTerminal {
  constructor() {
    this.cwd = '/home/j.mansour';
  }

  resolvePath(inputPath) {
    if (!inputPath || inputPath === '~') return '/home/j.mansour';
    const raw = inputPath.startsWith('/')
      ? inputPath
      : `${this.cwd === '/' ? '' : this.cwd}/${inputPath}`;
    const parts = raw.split('/').filter(Boolean);
    const stack = [];
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..') stack.pop();
      else stack.push(part);
    }
    return '/' + stack.join('/');
  }

  execute(rawLine) {
    const trimmed = rawLine.trim();
    if (!trimmed) return { output: '', clear: false };

    const [cmd, ...args] = trimmed.split(/\s+/);
    const lower = cmd.toLowerCase();

    if (lower === 'clear') return { output: '', clear: true };

    if (lower === 'help') {
      return {
        output: `Available commands:
  help              Show this help message
  clear             Clear terminal screen
  pwd               Print working directory
  ls [path]         List directory contents
  cd <path>         Change directory
  cat <file>        Display file contents
  strings <file>    Extract readable strings from binary
  whoami            Display current user
  hostname          Display workstation hostname
  ifconfig / ip a   Show network interface configuration
  ping <host>       Send simulated ICMP echo requests`,
        clear: false,
      };
    }

    if (lower === 'pwd') return { output: this.cwd, clear: false };
    if (lower === 'whoami') return { output: 'j.mansour', clear: false };
    if (lower === 'hostname') return { output: 'PC-01', clear: false };

    if (lower === 'ifconfig' || (lower === 'ip' && (args[0] === 'a' || args[0] === 'addr'))) {
      return {
        output: `eth0:
    inet 192.168.10.15/24
    gateway 192.168.10.1
    state UP`,
        clear: false,
      };
    }

    if (lower === 'ls') {
      const target = this.resolvePath(args[0] || '.');
      const node = FS_TREE[target];
      if (!node) return { output: `ls: cannot access '${args[0]}': No such file or directory`, clear: false };
      if (node.type === 'file') return { output: target.split('/').pop(), clear: false };
      return { output: node.children.join('   '), clear: false };
    }

    if (lower === 'cd') {
      const target = this.resolvePath(args[0] || '~');
      const node = FS_TREE[target];
      if (!node || node.type !== 'dir') {
        return { output: `cd: ${args[0] || '~'}: No such directory`, clear: false };
      }
      this.cwd = target;
      return { output: '', clear: false };
    }

    if (lower === 'cat') {
      if (!args[0]) return { output: 'cat: missing file operand', clear: false };
      const target = this.resolvePath(args[0]);
      const node = FS_TREE[target];
      if (!node) return { output: `cat: ${args[0]}: No such file or directory`, clear: false };
      if (node.type === 'dir') return { output: `cat: ${args[0]}: Is a directory`, clear: false };
      return { output: node.content, clear: false };
    }

    if (lower === 'strings') {
      if (!args[0]) return { output: 'strings: missing file operand', clear: false };
      const target = this.resolvePath(args[0]);
      const node = FS_TREE[target];
      if (!node || node.type !== 'file') {
        return { output: `strings: ${args[0]}: No such file`, clear: false };
      }
      return { output: node.strings || node.content, clear: false };
    }

    if (lower === 'ping') {
      const host = args[0];
      if (!host) return { output: 'ping: usage: ping <host>', clear: false };
      const reachable = new Set([
        '192.168.10.15',
        '192.168.10.20',
        '192.168.10.25',
        '192.168.10.1',
        '192.168.10.2',
        '192.168.10.254',
        '127.0.0.1',
        'intranet.nexora.local',
      ]);
      if (!reachable.has(host)) {
        return { output: `PING ${host}: Request timed out (100% packet loss)`, clear: false };
      }
      return {
        output: `PING ${host} (${host}): 56 data bytes
64 bytes from ${host}: icmp_seq=1 ttl=64 time=2.1 ms
64 bytes from ${host}: icmp_seq=2 ttl=64 time=1.9 ms
--- ${host} ping statistics ---
2 packets transmitted, 2 received, 0% packet loss`,
        clear: false,
      };
    }

    return { output: `${cmd}: command not found. Type 'help' for available commands.`, clear: false };
  }
}
