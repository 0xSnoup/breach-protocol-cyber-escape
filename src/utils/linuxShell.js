const LOCAL_FILES = {
  '/home/sysadmin': { type: 'dir', children: ['apps', 'notes.txt', 'interfaces.bak'] },
  '/home/sysadmin/apps': { type: 'dir', children: ['nexora_ops'] },
  '/home/sysadmin/apps/nexora_ops': {
    type: 'bin',
    content: `[ELF 64-bit LSB executable] Inspect with strings / objdump or Ghidra-Lite on Kali Desktop.`,
  },
  '/home/sysadmin/notes.txt': {
    type: 'file',
    content: `Shift Log — Thursday
- NexoraOps internal client backed up in ~/apps/nexora_ops
- Inspect binary in Ghidra/IDA if operator login is locked`,
  },
  '/home/sysadmin/interfaces.bak': {
    type: 'file',
    content: `auto eth0
iface eth0 inet static
  address 10.20.40.12/24`,
  },
};

const FTP_FILES = {
  'motd.txt': `Nexora Internal Drop Server (10.20.40.21)`,
  'ssh_backup.txt': `BASTION_HOST=10.20.40.34
USER=netops
PASS=Bastion#2026`,
};

const SSH_FILES = {
  'hosts.list': `10.20.50.10 srv-vault-01
10.20.50.2  sw-dist-01`,
  'auth_audit.log': `[22:14:03] Accepted password for rogue_insider from 10.20.40.99 port 51204 ssh2
[22:14:15] session opened -> pivot 10.20.50.0/24
[22:14:22] KEY_FRAG_2=PR0T0C0L`,
};

export class LinuxTerminal {
  constructor(onFragmentFound) {
    this.onFragmentFound = onFragmentFound;
    this.mode = 'local'; // 'local' | 'ftp' | 'ssh_pass' | 'ssh'
    this.cwd = '/home/sysadmin';
    this.downloaded = new Set();
  }

  getPrompt() {
    if (this.mode === 'ftp') return 'ftp>';
    if (this.mode === 'ssh_pass') return 'netops@10.20.40.34 password:';
    if (this.mode === 'ssh') return 'netops@log-bastion:~$';
    return `sysadmin@kali:${this.cwd}$`;
  }

  execute(rawLine) {
    const line = rawLine.trim();

    if (this.mode === 'ssh_pass') {
      if (line === 'Bastion#2026') {
        this.mode = 'ssh';
        return { output: `Welcome to log-bastion (10.20.40.34)`, clear: false };
      }
      this.mode = 'local';
      return { output: 'Permission denied, please try again.', clear: false };
    }

    if (!line) return { output: '', clear: false };
    const [cmd, ...args] = line.split(/\s+/);
    const lower = cmd.toLowerCase();

    if (lower === 'clear') return { output: '', clear: true };

    if (this.mode === 'ftp') {
      if (lower === 'help' || lower === '?') {
        return { output: 'Commands: ls, dir, get <file>, cat <file>, quit, exit', clear: false };
      }
      if (lower === 'ls' || lower === 'dir') {
        return { output: Object.keys(FTP_FILES).join('   '), clear: false };
      }
      if (lower === 'get' || lower === 'cat') {
        const fname = args[0];
        if (!fname || !FTP_FILES[fname]) {
          return { output: `550 Failed to open file '${fname || ''}'.`, clear: false };
        }
        this.downloaded.add(fname);
        LOCAL_FILES[`/home/sysadmin/${fname}`] = { type: 'file', content: FTP_FILES[fname] };
        if (!LOCAL_FILES['/home/sysadmin'].children.includes(fname)) {
          LOCAL_FILES['/home/sysadmin'].children.push(fname);
        }
        return { output: `226 Transfer complete.\n\n${FTP_FILES[fname]}`, clear: false };
      }
      if (lower === 'quit' || lower === 'exit' || lower === 'bye') {
        this.mode = 'local';
        return { output: '221 Goodbye.', clear: false };
      }
      return { output: `?Invalid FTP command '${cmd}'.`, clear: false };
    }

    if (this.mode === 'ssh') {
      if (lower === 'help') return { output: 'Commands: ls, cat <file>, grep <term> <file>, netstat, pwd, whoami, exit', clear: false };
      if (lower === 'pwd') return { output: '/home/netops', clear: false };
      if (lower === 'whoami') return { output: 'netops', clear: false };
      if (lower === 'ls') return { output: Object.keys(SSH_FILES).join('   '), clear: false };
      if (lower === 'cat') {
        const fname = args[0];
        if (!fname || !SSH_FILES[fname]) return { output: `cat: ${fname || ''}: No such file`, clear: false };
        if (fname === 'auth_audit.log') {
          this.onFragmentFound?.('Room 2 Fragment 2: PR0T0C0L');
        }
        return { output: SSH_FILES[fname], clear: false };
      }
      if (lower === 'grep') {
        const [term, fname] = args;
        if (!term || !fname || !SSH_FILES[fname]) {
          return { output: 'Usage: grep <pattern> <file>', clear: false };
        }
        const matched = SSH_FILES[fname]
          .split('\n')
          .filter((l) => l.toLowerCase().includes(term.toLowerCase()));
        if (fname === 'auth_audit.log' && matched.some((m) => m.includes('PR0T0C0L'))) {
          this.onFragmentFound?.('Room 2 Fragment 2: PR0T0C0L');
        }
        return { output: matched.join('\n') || '(no matching lines)', clear: false };
      }
      if (lower === 'netstat' || lower === 'ss') {
        return {
          output: `Active Internet connections (w/o servers)
Proto Local Address           Foreign Address         State
tcp   10.20.40.34:22          10.20.40.12:51422       ESTABLISHED
tcp   10.20.40.34:49102       10.20.40.99:4444        TIME_WAIT`,
          clear: false,
        };
      }
      if (lower === 'exit' || lower === 'logout') {
        this.mode = 'local';
        return { output: 'Connection to 10.20.40.34 closed.', clear: false };
      }
      return { output: `${cmd}: command not found`, clear: false };
    }

    if (lower === 'help') {
      return {
        output: `Built-in tools:
  help, clear, pwd, ls, cd, cat, grep, whoami, hostname
  file, strings, objdump, ifconfig, ip a, ping, netstat, nmap, ftp, ssh`,
        clear: false,
      };
    }

    if (lower === 'file') {
      const f = args[0] || '';
      if (f.includes('nexora_ops')) {
        return { output: '/home/sysadmin/apps/nexora_ops: ELF 64-bit LSB pie executable, x86-64, not stripped', clear: false };
      }
      return { output: `file: cannot open '${f}'`, clear: false };
    }

    if (lower === 'strings') {
      const f = args[0] || '';
      if (f.includes('nexora_ops')) {
        return {
          output: `NexoraOps Internal Client v2.1\ncheck_login\nstrcmp\nops_admin\nN0c#V4ult26\nAccess Granted`,
          clear: false,
        };
      }
      return { output: `strings: '${f}': No such file`, clear: false };
    }

    if (lower === 'objdump') {
      const target = args.find((a) => !a.startsWith('-')) || '';
      if (target.includes('nexora_ops')) {
        return {
          output: `00401180 <check_login>:\n  lea rsi, "ops_admin"\n  call strcmp@PLT\n  lea rsi, "N0c#V4ult26"\n  call strcmp@PLT`,
          clear: false,
        };
      }
      return { output: `Usage: objdump -d apps/nexora_ops`, clear: false };
    }

    if (lower === 'pwd') return { output: this.cwd, clear: false };
    if (lower === 'whoami') return { output: 'sysadmin', clear: false };
    if (lower === 'hostname') return { output: 'kali', clear: false };

    if (lower === 'netstat' || lower === 'ss') {
      return {
        output: `Proto Local Address           Foreign Address         State
tcp   10.20.40.12:51422       10.20.40.12:22          LISTEN
tcp   10.20.40.12:51804       10.20.40.21:21          TIME_WAIT`,
        clear: false,
      };
    }

    if (lower === 'ping') {
      const host = args[0] || '10.20.40.21';
      if (!host.startsWith('10.20.')) {
        return { output: `ping: ${host}: Destination Host Unreachable`, clear: false };
      }
      return {
        output: `PING ${host} (${host}) 56(84) bytes of data.
64 bytes from ${host}: icmp_seq=1 ttl=64 time=1.84 ms
64 bytes from ${host}: icmp_seq=2 ttl=64 time=1.79 ms`,
        clear: false,
      };
    }

    if (lower === 'grep') {
      const [term, fname] = args;
      const key = fname?.startsWith('/') ? fname : `${this.cwd}/${fname || ''}`;
      if (!term || !fname || !LOCAL_FILES[key] || LOCAL_FILES[key].type !== 'file') {
        return { output: 'Usage: grep <pattern> <file>', clear: false };
      }
      const matched = LOCAL_FILES[key].content
        .split('\n')
        .filter((l) => l.toLowerCase().includes(term.toLowerCase()));
      return { output: matched.join('\n') || '(no matching lines)', clear: false };
    }

    if (lower === 'ifconfig' || (lower === 'ip' && (args[0] === 'a' || args[0] === 'addr'))) {
      return {
        output: `eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500
    inet 10.20.40.12/24  brd 10.20.40.255
    state UP`,
        clear: false,
      };
    }

    if (lower === 'ls') {
      const node = LOCAL_FILES[this.cwd];
      return { output: node ? node.children.join('   ') : '', clear: false };
    }

    if (lower === 'cd') {
      const dir = args[0];
      if (!dir || dir === '~' || dir === '/home/sysadmin' || (dir === '..' && this.cwd === '/home/sysadmin/apps')) {
        this.cwd = '/home/sysadmin';
        return { output: '', clear: false };
      }
      if (dir === 'apps' || dir === '/home/sysadmin/apps') {
        this.cwd = '/home/sysadmin/apps';
        return { output: '', clear: false };
      }
      if (dir === '.') return { output: '', clear: false };
      return { output: `cd: ${dir}: No such directory`, clear: false };
    }

    if (lower === 'cat') {
      const f = args[0];
      const key = f?.startsWith('/') ? f : `${this.cwd}/${f || ''}`;
      if (!f || !LOCAL_FILES[key] || LOCAL_FILES[key].type !== 'file') {
        return { output: `cat: ${f || ''}: No such file`, clear: false };
      }
      return { output: LOCAL_FILES[key].content, clear: false };
    }

    if (lower === 'nmap') {
      const target = args[0] || '10.20.40.0/24';
      if (!target.includes('10.20.40')) {
        return { output: `Nmap done: 0 hosts up in ${target}.`, clear: false };
      }
      return {
        output: `Starting Nmap 7.94SVN scan on ${target}
Nmap scan report for 10.20.40.12
Host is up (0.0002s latency).

Nmap scan report for 10.20.40.21
Host is up (0.0014s latency).
PORT   STATE SERVICE VERSION
21/tcp open  ftp     vsftpd 3.0.5

Nmap scan report for 10.20.40.34
Host is up (0.0018s latency).
PORT   STATE SERVICE VERSION
22/tcp open  ssh     OpenSSH 9.2p1`,
        clear: false,
      };
    }

    if (lower === 'ftp') {
      const host = args[0];
      if (host !== '10.20.40.21') {
        return { output: `ftp: connect to ${host || '<host>'}: Connection refused`, clear: false };
      }
      this.mode = 'ftp';
      return {
        output: `Connected to 10.20.40.21.\n220 (vsFTPd 3.0.5)\n230 Login successful.`,
        clear: false,
      };
    }

    if (lower === 'ssh') {
      const target = args[0];
      if (!target || !target.includes('10.20.40.34')) {
        return { output: `ssh: connect to host ${target || '<user@host>'}: Connection refused`, clear: false };
      }
      if (!target.startsWith('netops@')) {
        return { output: `ssh: unknown user for 10.20.40.34`, clear: false };
      }
      this.mode = 'ssh_pass';
      return { output: `netops@10.20.40.34's password:`, clear: false };
    }

    return { output: `${cmd}: command not found`, clear: false };
  }
}
