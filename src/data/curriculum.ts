export type Lesson = {
  id: string;
  part: "Concepts" | "Lab A — MacBook VMs" | "Lab B — Two x86_64 PCs" | "Warewulf 4 in Practice" | "Slurm & Takeover";
  title: string;
  minutes: number;
  level: "Foundation" | "Hands-on" | "Takeover";
  goal: string;
  body: string[];
  commands?: { label: string; code: string }[];
  checklist: string[];
  pitfalls?: string[];
};

export const LESSONS: Lesson[] = [
  // ── CONCEPTS ──────────────────────────────────────────────
  {
    id: "c1", part: "Concepts", title: "What Warewulf actually does", minutes: 12, level: "Foundation",
    goal: "Explain Warewulf in one paragraph to a colleague — and name what it is not.",
    body: [
      "Warewulf is a provisioning system for HPC compute nodes. It does not manage jobs (that is Slurm), filesystems (that is Lustre/GPFS/NFS), or users' software stacks. It answers one question: when a bare node powers on with no OS on disk, how does it get a working, identical, up-to-date Linux system in under a minute?",
      "The answer is network boot: the node asks DHCP for an address and a boot file, downloads an iPXE bootloader over TFTP/HTTP, then downloads a kernel and initramfs. Warewulf builds that initramfs as a container image (VNFS / Warewulf container) and, on first boot, unpacks it into a tmpfs RAM filesystem. The node is therefore diskless by default: no local install to drift, patch, or rescue.",
      "Warewulf 4 changed the shape of this. Version 3 used a monolithic VNFS image built with wwinit. Version 4 uses containers (built with Buildah / warewulf container build), a YAML configuration model (warewulf.yaml plus node/profile definitions), and a Go-based CLI. If documentation you find mentions wwinit, wwsetup, or /opt/warewulf/chroots, it is version 3 — do not follow it on a 4.x server.",
    ],
    commands: [{ label: "The mental model", code: "# Power on → DHCP → iPXE → kernel + initramfs → tmpfs rootfs → systemd\n# Warewulf owns: DHCP hints, boot files, images, node definitions\n# Slurm owns:    scheduling, allocation, accounting\n# You own:       linking the two (labels, partitions, node states)" }],
    checklist: ["I can say what Warewulf does in one sentence", "I can name three things Warewulf does NOT do", "I can spot v3 docs (wwinit/wwsetup) vs v4 docs (warewulf container / YAML)"],
    pitfalls: ["Treating Warewulf as an installer like Ansible or Kickstart — it provisions a RAM image every boot, it does not install to disk (unless you add a diskful workflow)."],
  },
  {
    id: "c2", part: "Concepts", title: "The boot path, step by step", minutes: 15, level: "Foundation",
    goal: "Trace a node from power-on to login prompt, and know where to look when it stalls.",
    body: [
      "1) DHCP: the node broadcasts; the server replies with an IP, gateway, and a boot filename (usually ipxe.efi or undionly.kpxe). 2) TFTP/HTTP: the node fetches iPXE. 3) iPXE: asks Warewulf's HTTP service (port 8080) for a boot config keyed by MAC address. 4) Kernel + initramfs: downloaded to RAM. 5) Init: unpacks the container image into tmpfs, mounts NFS/Lustre for /home and /scratch, starts systemd.",
      "Every failure maps to a stage. No address → DHCP/network. Stuck at iPXE → TFTP or HTTP 8080. Kernel loads but nothing else → initramfs/image problem. Boots but no home → NFS/Lustre, not Warewulf. Capture the stage first; only then read logs.",
      "Warewulf renders per-node boot configs from templates. A node definition (name, MAC, IP, profile, kernel args) plus a profile (image, overlays, defaults) produces what the node actually downloads. Change the definition, then re-render — nodes do not pick up edits until the config is regenerated and the node reboots.",
    ],
    commands: [{ label: "Watch a boot on the server", code: "sudo journalctl -fu warewulf-httpd -fu warewulf-provision -fu dhcpd\n# and on the node: dmesg | head -50   # what did it download, from where?" }],
    checklist: ["I can name the five boot stages in order", "I can map a symptom to a stage", "I know nodes need a re-render + reboot after definition changes"],
  },
  {
    id: "c3", part: "Concepts", title: "Images, profiles, overlays, nodes", minutes: 18, level: "Foundation",
    goal: "Use the four core nouns of Warewulf 4 without mixing them up.",
    body: [
      "Image (container): the OS itself — a Rocky 9 container built from a Containerfile, imported into Warewulf. One image can serve many nodes. Profile: a reusable bundle — which image, which kernel arguments, which overlays, default network settings. Node: one physical machine — MAC, IP, hostname, and the profile it inherits from. Overlay: a filesystem layer applied on top of the image at boot (system overlay for /etc, runtime overlay for per-node files like SSH host keys and Slurm configs).",
      "Think of it as inheritance: image → profile → node. A node can override any profile value. Overlays are how you customise without rebuilding the image: change an overlay, push it, reboot — no image rebuild. Rebuilding an image is slow; editing an overlay is fast. Prefer overlays for config, images for OS/packages.",
      "Warewulf 4 stores this in YAML under /etc/warewulf/ (warewulf.yaml for the server, plus nodes and profiles). The CLI (wwctl) is the front end: `wwctl node list`, `wwctl profile list`, `wwctl container list`, `wwctl overlay list`. Learn to read the YAML behind the CLI — at takeover time someone will have hand-edited it.",
    ],
    commands: [{ label: "The four nouns, live", code: "wwctl container list\nwwctl profile list\nwwctl node list\nwwctl overlay list\nsudo cat /etc/warewulf/warewulf.yaml" }],
    checklist: ["Image vs profile vs node vs overlay — I can define each", "I know when to edit an overlay instead of rebuilding an image", "I can find the YAML behind the CLI"],
  },
  {
    id: "c4", part: "Concepts", title: "Diskless vs diskful — and your Rocky 8 divergence", minutes: 15, level: "Foundation",
    goal: "Understand why your workplace's custom diskful script exists, and what it costs.",
    body: [
      "Upstream Warewulf 4 is diskless-first: the root filesystem lives in RAM, rebuilt from the container image at every boot. That gives perfect uniformity and instant rollback — but the node needs enough RAM for the image, and anything not in an overlay or a network filesystem vanishes on reboot.",
      "Diskful provisioning instead installs or syncs a real root filesystem onto local disk (your custom script, instead of Ignition). It survives reboots without re-downloading, can use local storage, and often fits older hardware — but nodes can drift, local installs need patching, and a bad local disk means a node that boots nothing.",
      "Your production stack (Rocky 8 + custom script) diverges from upstream in two ways: OS version and provisioning method. Treat upstream Rocky 9/10 diskless as the reference model you learn, then document every place your site differs. The takeover risk is not the divergence itself — it is undocumented divergence. Lab B includes a diskful exercise so you can compare, not just believe.",
    ],
    checklist: ["Diskless pros/cons in one line each", "Diskful pros/cons in one line each", "I can list at least two ways my site diverges from upstream"],
    pitfalls: ["Assuming Rocky 8 behaves like Rocky 9 for container builds, kernel modules, or Slurm versions — test, don't assume."],
  },
  {
    id: "c5", part: "Concepts", title: "Where Warewulf fits with Slurm", minutes: 12, level: "Foundation",
    goal: "Draw the boundary between provisioning and scheduling, and the three places they touch.",
    body: [
      "Slurm decides which jobs run where. Warewulf decides what OS a node runs. They touch in exactly three places: (1) Node inventory — Slurm's slurm.conf NodeName entries must match Warewulf node names, or jobs land on nodes that don't exist. (2) Node state — a node that fails to boot should be marked down in Slurm (scontrol update) so the scheduler stops sending work. (3) Configuration delivery — Slurm client configs (slurm.conf, cgroup.conf) reach nodes via Warewulf overlays or the image.",
      "A common takeover trap: someone fixed a boot problem by hand-editing a node in Slurm, or vice versa, and the two inventories drifted. Your job is a single source of truth for node names and a habit of checking both systems after any change.",
    ],
    checklist: ["I can name the three Warewulf↔Slurm touch points", "I know to check scontrol show node after a provisioning change"],
  },

  // ── LAB A: MACBOOK ────────────────────────────────────────
  {
    id: "a1", part: "Lab A — MacBook VMs", title: "Pick your hypervisor: Lima vs UTM", minutes: 20, level: "Hands-on",
    goal: "Set up a 2-VM lab (server + node) on Apple Silicon that can actually PXE-boot.",
    body: [
      "Containers (Podman, Docker, Colima, OrbStack) share the Mac's kernel — they cannot PXE-boot, cannot run a different kernel, and cannot test Warewulf's core job. You need real VMs. On Apple Silicon your two good free options are Lima (scriptable, headless, Apple Virtualization framework — fastest to reset) and UTM (QEMU, GUI, easiest to watch a node boot). Tart is a scriptable alternative to Lima; Parallels/VMware Fusion are paid but fastest.",
      "Topology: one VM is the Warewulf server (Rocky 9/10, 4 vCPU, 8 GB RAM, 40 GB disk). The second is a bare node VM (2 vCPU, 4 GB RAM, small disk — it will boot over the network, not from disk). Put both on a private virtual network so the Mac's real DHCP server never interferes. Lima: use a dedicated lima network. UTM: use a QEMU 'user' or host-only/shared network and disable the host's DHCP on that segment — or better, let the server VM be the only DHCP source on a host-only network.",
      "Expect nested-virtualization limits: do not try to run KVM inside the server VM on Lima/UTM unless you enable nested virt in UTM settings. For Warewulf itself you don't need it — the node is a VM, not a VM inside a VM.",
      "Mount a MacBook directory into the server VM so files move easily and your work survives VM resets. Create ~/warewulf-lab on the Mac, then mount it at /mnt/lab in the VM (Lima mounts are declared in the instance YAML under mounts:, with writable: true). Inside the VM the directory appears at /mnt/lab; on the Mac it is ~/warewulf-lab — edit Containerfiles, overlays and notes on the Mac in your normal editor, and they are instantly visible in the VM. Keep lab notes, backups of /etc/warewulf, and the Containerfile in this shared directory, not only inside the VM disk.",
    ],
    commands: [
      { label: "Lima — server VM (Apple Silicon)", code: "limactl create --name=ww-server template://rocky-9  # adjust template to your Lima version\nlimactl start ww-server\nlimactl shell ww-server" },
      { label: "Lima — mount a MacBook directory (do this before first start, or edit the YAML and restart)", code: "mkdir -p ~/warewulf-lab\n# In ~/.lima/ww-server/lima.yaml, add under mounts: (or use --mount on create)\n#   - location: \"/Users/YOU/warewulf-lab\"\n#     mountPoint: \"/mnt/lab\"\n#     writable: true\nlimactl stop ww-server && limactl start ww-server\nls /mnt/lab   # inside the VM — same files as ~/warewulf-lab on the Mac" },
      { label: "UTM — quick spec", code: "# Server VM: Rocky 9/10 ISO, 4 CPU, 8 GB RAM, 40 GB disk, host-only NIC\n# Node VM:   2 CPU, 4 GB RAM, 10 GB disk (unused), NIC set to PXE/Network boot first\n# Shared folder: UTM > Settings > Sharing > enable, then mount it in the VM (spice-vdagent / virtio-9p)" },
    ],
    checklist: ["Server VM boots to a login", "Node VM exists and is on the same private network", "Host DHCP cannot reach the lab network", "MacBook directory mounted at /mnt/lab and writable from both sides"],
    pitfalls: ["Using Podman/Colima to 'test Warewulf' — containers cannot PXE-boot. Use them only to practise YAML/systemd."],
  },
  {
    id: "a2", part: "Lab A — MacBook VMs", title: "Install Warewulf 4 on the server VM", minutes: 40, level: "Hands-on",
    goal: "A working wwctl on Rocky 9/10, with DHCP, TFTP and HTTP provision services running.",
    body: [
      "Install from the Warewulf COPR / official Rocky 9/10 packages following the current upstream docs for 4.x — package names and service units changed between 3 and 4, so use docs matched to the version you installed, not memory. Then run the initialisation: `wwctl init` (creates /etc/warewulf, default config, and the provision services).",
      "Verify each service separately before touching nodes: DHCP answers (from the node VM), TFTP serves the iPXE binary, HTTP on 8080 answers. `wwctl server status` and `systemctl status warewulf-provision warewulf-httpd` are your first checks. Record the exact install commands in your lab notes — you will replay them on bare metal in Lab B.",
    ],
    commands: [{ label: "Install & initialise (Rocky 9/10, v4)", code: "sudo dnf install -y warewulf warewulf-httpd warewulf-provision  # verify names against upstream 4.x docs\nsudo wwctl init\nsudo systemctl enable --now warewulf-provision warewulf-httpd\nwwctl server status" }],
    checklist: ["wwctl runs without error", "wwctl init completed", "provision + httpd services are active", "I recorded the exact install commands"],
  },
  {
    id: "a3", part: "Lab A — MacBook VMs", title: "Build an image and boot the node VM", minutes: 60, level: "Hands-on",
    goal: "The node VM PXE-boots into a Warewulf image and reaches a shell.",
    body: [
      "Build a minimal Rocky container image with `wwctl container build` from a Containerfile, import it, create a profile pointing at it, then register the node VM with its MAC address (get it from the VM's settings or `ip link` inside). Set the node to network-boot first in its VM settings, power it on, and watch the boot stages from Lab C2.",
      "First boot will be slow (image downloads and unpacks into tmpfs). Second boot is faster. If it stalls, work the boot-path checklist: DHCP → TFTP → HTTP 8080 → kernel → init.",
    ],
    commands: [{ label: "Image → profile → node", code: "sudo wwctl container build --yes rocky9-minimal\nsudo wwctl container list\n# create profile + node from the CLI or by editing /etc/warewulf YAML, then:\nsudo wwctl node sync\nsudo wwctl overlay build --all" }],
    checklist: ["Node VM reaches a login prompt over the network", "Second boot is noticeably faster", "I can name which stage each log line belongs to"],
    pitfalls: ["Wrong MAC address in the node definition — the node gets a generic/default boot config. Always copy the MAC from the VM, not from memory."],
  },
  {
    id: "a4", part: "Lab A — MacBook VMs", title: "Overlays: change config without rebuilding", minutes: 35, level: "Hands-on",
    goal: "Deliver a file (e.g. a hostname banner or a config) via an overlay and see it after reboot.",
    body: [
      "Create a small overlay, add a file (start with /etc/motd or a marker file in /etc), build the overlay, reboot the node VM. The file should appear without any image rebuild. This is the single most useful Warewulf skill for daily operation: most 'node config' requests are overlay edits, not image rebuilds.",
      "Then break it on purpose: put a file in the wrong overlay path, rebuild, reboot, observe it missing, and fix it. Knowing the failure mode is worth more than a clean first try.",
    ],
    commands: [{ label: "Overlay loop", code: "sudo wwctl overlay edit --name runtime --node testnode /etc/motd\nsudo wwctl overlay build --all\n# reboot node VM, then: cat /etc/motd" }],
    checklist: ["Overlay change visible after reboot", "No image rebuild was needed", "I deliberately broke and fixed one overlay"],
  },

  // ── LAB B: BARE METAL ─────────────────────────────────────
  {
    id: "b1", part: "Lab B — Two x86_64 PCs", title: "Wire the bare-metal lab safely", minutes: 30, level: "Hands-on",
    goal: "An isolated server + node on x86_64 that cannot disturb your production network.",
    body: [
      "PC 1 = Warewulf server (Rocky 9/10, or Rocky 8 if you want to mirror production — note the difference). PC 2 = node, with PXE/network boot enabled in UEFI/BIOS and Secure Boot disabled (iPXE unsigned images will not boot with Secure Boot on). Connect them with a single Ethernet cable, or a small unmanaged switch with nothing else plugged in.",
      "Isolation is the whole point: a lab DHCP server on your office LAN will hand addresses to real machines. Direct cable or isolated switch only, until you have proven DHCP is scoped to the lab subnet. Give the server a static IP (e.g. 192.168.100.1/24) and let it be the only DHCP server on that segment.",
    ],
    commands: [{ label: "Pre-flight checks", code: "# Server: static IP, only lab NIC up\nsudo nmcli connection modify ens3 ipv4.addresses 192.168.100.1/24 ipv4.method manual\n# Node BIOS: Network Boot first, Secure Boot OFF, CSM/Legacy only if UEFI PXE fails" }],
    checklist: ["Server has static lab IP", "Node boots from network first", "No cable from the lab switch to the office LAN"],
    pitfalls: ["Plugging the lab switch into the office LAN 'just to test internet' — your lab DHCP will answer real machines."],
  },
  {
    id: "b2", part: "Lab B — Two x86_64 PCs", title: "Replay the MacBook install, for real", minutes: 50, level: "Hands-on",
    goal: "The same install commands from Lab A2 work on bare metal — with real hardware differences noted.",
    body: [
      "Replay your recorded install from Lab A2 on PC 1, then boot PC 2. Bare metal adds real variables the MacBook hid: NIC driver/firmware in the initramfs, UEFI vs legacy boot, and CPU/RAM limits. If the node gets an address but no kernel, suspect the NIC driver or the boot protocol (UEFI ipxe.efi vs legacy undionly.kpxe) before blaming Warewulf.",
      "Document every difference from the VM run in a table: what changed, why, and the fix. That table is the start of your takeover runbook.",
    ],
    checklist: ["PC 2 boots over the network", "Differences vs VM run are written down", "NIC driver + boot protocol identified"],
  },
  {
    id: "b3", part: "Lab B — Two x86_64 PCs", title: "Diskful experiment: your custom script vs upstream", minutes: 45, level: "Takeover",
    goal: "Understand what your site's diskful workflow does that upstream diskless does not — by trying both.",
    body: [
      "On PC 2, run your workplace's custom diskful boot script (in a lab-safe way: only on this PC, only on the isolated network). Note what it installs, where it writes, how long it takes, and what happens on a second reboot. Then compare with the diskless Warewulf boot from Lab A3/B2: speed, uniformity, what survives a reboot, what breaks when the disk fails.",
      "The output is a one-page comparison you can hand to your predecessor: diskful wins on X, diskless wins on Y, migration risk is Z. You do not need to decide the migration — you need to be able to defend the current choice and price the alternative.",
    ],
    checklist: ["Diskful boot observed end-to-end", "One-page diskful-vs-diskless comparison written", "Reboot behaviour of both recorded"],
  },

  // ── WAREWULF IN PRACTICE ──────────────────────────────────
  {
    id: "p1", part: "Warewulf 4 in Practice", title: "Day-to-day operations cheat sheet", minutes: 25, level: "Hands-on",
    goal: "Do the five operations you will do most often, without looking them up.",
    body: [
      "Add a node: get MAC → `wwctl node add` (or edit YAML) → assign profile → sync → reboot node. Change config: edit overlay → build overlay → reboot. Change OS/packages: edit Containerfile → rebuild image → reboot (plan this; it is slow). Fix a bad node: check boot stage, check `wwctl node list`, re-sync, reboot. Roll back: rebuild the previous image/overlay — keep the last known-good image name written down.",
      "Habit that saves you: after every change, run `wwctl node list` and `wwctl server status`, and reboot one test node before touching production nodes.",
    ],
    commands: [{ label: "The five operations", code: "wwctl node add <name> --net0.mac=<MAC> --net0.ip=<IP> --profiles=<profile>\nwwctl node sync\nwwctl overlay build --all\nwwctl container rebuild <image> --yes\nwwctl server status" }],
    checklist: ["I added a node end-to-end", "I changed config via overlay", "I rebuilt an image once"],
  },
  {
    id: "p2", part: "Warewulf 4 in Practice", title: "Troubleshooting decision tree", minutes: 20, level: "Hands-on",
    goal: "Given a node that won't boot, reach the right fix in under 15 minutes.",
    body: [
      "No IP address → DHCP: is the server reachable on that segment? Is another DHCP server answering? Wrong IP / wrong boot file → node definition: is the MAC correct and the node synced? iPXE loads, then hangs → HTTP 8080: `curl` the boot config from the server yourself. Kernel loads, black screen → initramfs/image: rebuild the image, check kernel version matches modules. Boots, but apps missing → overlay vs image: is it config (overlay) or package (image)?",
    ],
    commands: [{ label: "Self-test the server side", code: "curl -s http://<server>:8080/warewulf/pxelinux.cfg/<MAC> | head\nsudo journalctl -fu warewulf-httpd --since '-10 min'" }],
    checklist: ["I can walk the decision tree out loud", "I have used curl against :8080 myself"],
  },
  {
    id: "p3", part: "Warewulf 4 in Practice", title: "Backups, versions, and change control", minutes: 15, level: "Takeover",
    goal: "Never lose a working configuration again.",
    body: [
      "Back up /etc/warewulf (YAML + warewulf.yaml) and your Containerfiles before any change — they are small, and they are the whole system. Pin the Warewulf version you run; upgrades between 4.x minors can change defaults. Keep a 'last known good' image and overlay build, and write down the exact commands that produced them. At takeover, ask the predecessor for: current version, where YAML lives, last backup, and who else can change it.",
    ],
    checklist: ["Backup of /etc/warewulf taken and restored once", "Version pinned and recorded", "Last-known-good image named"],
  },

  // ── SLURM & TAKEOVER ──────────────────────────────────────
  {
    id: "s1", part: "Slurm & Takeover", title: "Wire Slurm to your lab nodes", minutes: 50, level: "Takeover",
    goal: "A Slurm partition whose nodes are Warewulf-provisioned, with a job that runs on the node.",
    body: [
      "Install Slurm on the server VM/PC (slurmctld + slurmdbd if you want accounting; start with just slurmctld + slurmd). Add NodeName entries matching your Warewulf node names exactly, and a PartitionName using those nodes. Deliver slurm.conf to nodes via a Warewulf overlay (not by hand-editing each node — hand edits vanish on reboot in diskless mode).",
      "Then: `sinfo` shows the partition, `scontrol show node` shows the node, `srun hostname` runs on the node, and a batch job writes output. Finally, take the node down in Warewulf terms (stop its boot / mark it down with `scontrol update NodeName=<node> State=DRAIN`) and confirm Slurm stops scheduling to it.",
    ],
    commands: [{ label: "Slurm ↔ Warewulf wiring", code: "# slurm.conf (server + overlay copy for nodes)\nNodeName=node01 CPUs=2 State=UNKNOWN\nPartitionName=lab Nodes=node01 Default=YES MaxTime=30\nsinfo\nsrun --nodes=1 hostname\nscontrol update NodeName=node01 State=DRAIN" }],
    checklist: ["sinfo shows the partition", "srun hostname runs on the node", "DRAIN stops scheduling to a bad node"],
  },
  {
    id: "s2", part: "Slurm & Takeover", title: "The takeover checklist", minutes: 20, level: "Takeover",
    goal: "A document your predecessor signs, and you can run the cluster from on day one.",
    body: [
      "Before you take over: (1) Inventory — every node, its MAC/IP/profile, in one table, cross-checked against Slurm. (2) Access — sudo/SSH keys, where secrets live, who the backup admin is. (3) Versions — Warewulf, Rocky, Slurm, kernel. (4) Backups — /etc/warewulf, Containerfiles, slurm.conf, last known good image. (5) Runbook — boot a node, add a node, rebuild an image, drain a node, restore from backup. (6) Known quirks — the Rocky 8 diskful script, any hand-edits, any nodes that 'just work' and why.",
      "Shadow the predecessor for one full cycle: they do a change, you watch; then you do a change, they watch. Only then sign. This tutorial's labs are designed to make that shadowing a formality, not a rescue.",
    ],
    checklist: ["Node inventory cross-checked with Slurm", "Versions recorded", "Backups verified by restore", "One shadowed change each way"],
  },
];
