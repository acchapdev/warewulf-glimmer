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

  // ── LAB A: MACBOOK (LIMA) ─────────────────────────────────
  {
    id: "a1", part: "Lab A — MacBook VMs", title: "Install Lima and plan the lab network", minutes: 15, level: "Hands-on",
    goal: "Lima installed, the lab folder created, and a clear picture of what this lab can and cannot test.",
    body: [
      "Lima (https://lima-vm.io) is the lab hypervisor: it runs real Linux VMs on Apple's Virtualization framework, entirely from the command line, and resetting a VM is one command. If you don't have it yet, install it with Homebrew. You want a recent 2.x — the shared user-v2 network used below needs at least 0.18, and the rocky-9 template needs 2.0.",
      "The lab is two VMs: ww-server (Rocky 9, 4 vCPU, 8 GB RAM, 40 GB disk) runs Warewulf; ww-node (2 vCPU, 4 GB, 10 GB) plays the compute node. Both attach to Lima's user-v2 network — a NAT network shared by all your Lima instances, 192.168.104.0/24 by default. Guests reach each other by name: lima-ww-server.internal and lima-ww-node.internal. Outbound internet still works through the NAT, so dnf works inside both VMs.",
      "Be clear about what the MacBook lab can and cannot test. A Lima VM always boots from its own disk image, and user-v2 is a layer-3 NAT — so the node VM's firmware can never see a DHCP or TFTP server running inside the server VM. Lab A therefore exercises everything after that handoff: the image, kernel, overlays and the HTTP provisioning service (warewulfd on port 9873). You do iPXE's job by hand with kexec. The DHCP → TFTP → iPXE stages are tested for real on the x86_64 PCs in Lab B — the two labs are one sequence.",
      "Keep your work on the Mac: ~/warewulf-lab is mounted into ww-server at /mnt/lab (writable). Containerfiles, overlay sources, lab notes and backups of /etc/warewulf live there, so resetting a VM never costs you your work.",
    ],
    commands: [
      { label: "Install Lima (skip if you have it) — https://lima-vm.io", code: "brew install lima\nlimactl --version          # want 2.x\nmkdir -p ~/warewulf-lab    # your lab folder on the Mac" },
    ],
    checklist: ["Lima installed and limactl --version prints 2.x", "~/warewulf-lab created on the Mac", "I can say why DHCP/TFTP can't be tested here — and where they will be (Lab B)"],
    pitfalls: ["Containers (Podman/Colima) still can't test any of this — they share the Mac's kernel. Use them only to practise YAML/systemd."],
  },
  {
    id: "a2", part: "Lab A — MacBook VMs", title: "Create the server VM, step by step", minutes: 20, level: "Hands-on",
    goal: "ww-server running Rocky 9 with the right size, the lab network attached, and your Mac folder mounted at /mnt/lab.",
    body: [
      "One command defines the server VM. It starts from Lima's rocky-9 template — on Apple Silicon Lima picks the aarch64 image automatically, and Warewulf publishes aarch64 RPMs, so the whole lab runs natively — then overrides resources, network and mounts.",
      "What each part does: --cpus/--memory/--disk size the VM; --network=lima:user-v2 attaches it to the shared lab network (this replaces Lima's default 192.168.5.0/24 slirp network — that is expected, and limactl shell keeps working); the --set expression replaces the template's default read-only mount of your home directory with a writable mount of ~/warewulf-lab at /mnt/lab.",
      "Start it and shell in. The first start downloads the Rocky 9 image (~300 MB) and runs cloud-init; later starts take seconds. Inside, verify that the second network interface has a 192.168.104.x address — that is the lab network — and that /mnt/lab is your Mac folder.",
    ],
    commands: [
      { label: "Create and start ww-server", code: "limactl create --name=ww-server \\\n  --cpus=4 --memory=8 --disk=40 \\\n  --network=lima:user-v2 \\\n  --set '.mounts = [{\"location\": \"~/warewulf-lab\", \"mountPoint\": \"/mnt/lab\", \"writable\": true}]' \\\n  template://rocky-9\n\nlimactl start ww-server     # first start downloads Rocky 9 and runs cloud-init\nlimactl shell ww-server" },
      { label: "Verify, inside ww-server", code: "ip -br addr                          # second NIC should show 192.168.104.x (the lab network)\nls -la /mnt/lab                      # your Mac's ~/warewulf-lab\necho \"lab works\" > /mnt/lab/notes.md  # then check it appeared on the Mac" },
    ],
    checklist: ["ww-server created and started", "Lab-network interface has a 192.168.104.x address", "/mnt/lab is writable from inside the VM and shows up on the Mac"],
    pitfalls: ["If limactl start asks whether to open an editor or continue, answer y — your flags were already applied. If the create command fails on the --set expression, check the single vs double quotes: the expression itself must stay in single quotes."],
  },
  {
    id: "a3", part: "Lab A — MacBook VMs", title: "Create the node VM and prove the network", minutes: 15, level: "Hands-on",
    goal: "ww-node on the lab network, its MAC and IP recorded, and guest-to-guest connectivity proven.",
    body: [
      "The node VM is the same recipe, smaller, and with no Mac mounts (--mount-none) — a compute node has no business seeing your home directory.",
      "Inside ww-node, find the lab NIC and record its MAC address. That MAC is the node's Warewulf ID (wwid): every file warewulfd serves is keyed by it, and you will register it in lesson A5. Also note the node's actual lab IP — you'll use it as the node's --ipaddr. Write both into ~/warewulf-lab/notes.md on the Mac.",
      "Prove the two VMs can talk: ping the server by its Lima DNS name. Then install kexec-tools — in lesson A6 you will use kexec to do what iPXE does on real hardware.",
    ],
    commands: [
      { label: "Create and start ww-node", code: "limactl create --name=ww-node \\\n  --cpus=2 --memory=4 --disk=10 \\\n  --mount-none \\\n  --network=lima:user-v2 \\\n  template://rocky-9\n\nlimactl start ww-node\nlimactl shell ww-node" },
      { label: "Verify, inside ww-node", code: "ip -br addr                              # lab NIC: 192.168.104.y — note the IP\nDEV=$(ip -o -4 addr | awk '/192.168.104/ {print $2}')\ncat /sys/class/net/$DEV/address         # the node's wwid — record it!\nping -c2 lima-ww-server.internal         # guest-to-guest works\nsudo dnf install -y kexec-tools" },
    ],
    checklist: ["ww-node created and on the lab network", "Node's MAC and lab IP recorded in notes.md", "ping lima-ww-server.internal succeeds", "kexec-tools installed in ww-node"],
    pitfalls: ["If the lima-*.internal names don't resolve in your Lima version, use the IP addresses from ip -br addr instead — nothing else in the lab depends on the names."],
  },
  {
    id: "a4", part: "Lab A — MacBook VMs", title: "Install Warewulf 4 on the server VM", minutes: 40, level: "Hands-on",
    goal: "warewulfd running on ww-server, listening on 9873, configured for the lab.",
    body: [
      "Install the current 4.x RPM from the GitHub releases page (https://github.com/warewulf/warewulf/releases). On the Apple Silicon lab that's the .el9.aarch64.rpm; on x86_64 hardware (Lab B, and production) it's .el9.x86_64.rpm — and .el8 RPMs exist too, so the same package family covers your Rocky 8 production OS. Always check the releases page for the latest version instead of trusting the example below.",
      "Before starting the daemon, edit /etc/warewulf/warewulf.conf for the lab: set dhcp: enabled: false and tftp: enabled: false — nothing can PXE to this VM, and you'll enable both in Lab B. Set warewulf: secure: false so the provisioning routes answer ordinary curl/kexec requests during the labs (production keeps it true). Leave the port at its default, 9873.",
      "Then start the single daemon: in Warewulf 4 everything — iPXE scripts, kernel, image, overlays — is served by warewulfd over HTTP on 9873. If a document mentions separate warewulf-httpd or warewulf-provision services, it is v3-era; don't follow it. wwctl configure --all writes the configs for the services Warewulf drives (dhcpd, tftp, nfs, ssh, hostfile) and enables the ones you turned on.",
      "Open the firewall once with the warewulf service (add dhcp, nfs and tftp in Lab B when you enable them). Verify before touching the node: warewulfd active and listening on 9873. Record the exact version and commands in your notes — you will replay them on bare metal in Lab B.",
    ],
    commands: [
      { label: "Install & initialise (check the releases page for the latest version)", code: "# inside ww-server\nsudo dnf install -y \\\n  https://github.com/warewulf/warewulf/releases/download/v4.7.2/warewulf-4.7.2-1.el9.aarch64.rpm\n\nsudo vi /etc/warewulf/warewulf.conf\n#   dhcp:     enabled: false    (nothing can PXE to this VM; Lab B enables it)\n#   tftp:     enabled: false    (same)\n#   warewulf: secure: false     (lab only — lets curl/kexec fetch overlays)\n\nsudo systemctl enable --now warewulfd\nsudo wwctl configure --all\nsudo systemctl restart firewalld\nsudo firewall-cmd --permanent --add-service=warewulf && sudo firewall-cmd --reload" },
      { label: "Verify", code: "systemctl status warewulfd --no-pager\nss -ltn | grep 9873            # warewulfd listening\nwwctl --version                # record this in your notes" },
    ],
    checklist: ["warewulfd active and listening on 9873", "wwctl configure --all ran clean", "Lab config has dhcp/tftp disabled and secure: false", "Version and exact commands recorded in notes.md"],
    pitfalls: ["SELinux on a fresh install: once you enable TFTP (Lab B), run restorecon -Rv /var/lib/tftpboot/ after wwctl configure, or the TFTP downloads fail.", "If firewalld isn't running in your image, skip the firewall block — but remember it exists; production will have it."],
  },
  {
    id: "a5", part: "Lab A — MacBook VMs", title: "Import an image and register the node", minutes: 40, level: "Hands-on",
    goal: "A built Rocky 9 image on the default profile, ww-node registered by MAC, and the node's iPXE script rendered.",
    body: [
      "Import a stock OS image: wwctl image import pulls ghcr.io/warewulf/warewulf-rockylinux:9 (multi-arch, so aarch64 works on the Apple Silicon lab) and --build unpacks it, extracts its kernel and prepares it for provisioning. Assign it to the default profile and set the profile's netmask and gateway to the lab network.",
      "Register ww-node with the MAC and IP you recorded in A3. In production you might set --discoverable=true to let unknown MACs add themselves as they boot; in the lab, explicit is better — you want to see exactly what a node definition contains.",
      "Build the overlays — the per-node config layers — then ask the server for the node's iPXE script with curl. This is exactly what a real node's iPXE fetches first, and it tells you the kernel, image and kernel arguments the node will boot. Reading this script is a genuine production debugging skill: it is the fastest way to see what Warewulf thinks a node is.",
    ],
    commands: [
      { label: "Image → profile → node (inside ww-server)", code: "sudo wwctl image import docker://ghcr.io/warewulf/warewulf-rockylinux:9 rockylinux-9 --build\nwwctl image list\nsudo wwctl profile set default --image=rockylinux-9 \\\n  --netmask=255.255.255.0 --gateway=192.168.104.1\n\n# register the node — use the MAC and IP you recorded in A3\nsudo wwctl node add ww-node --ipaddr=192.168.104.Y --hwaddr=AA:BB:CC:DD:EE:FF\nwwctl node list -a ww-node\n\nsudo wwctl overlay build" },
      { label: "Ask for the node's boot script (what iPXE would get)", code: "curl -s http://localhost:9873/ipxe/AA:BB:CC:DD:EE:FF | less\n# note the kernel/, image/ and system/ URLs and the KernelArgs — A6 uses them" },
    ],
    checklist: ["rockylinux-9 imported and built", "default profile points at it with lab netmask/gateway", "ww-node registered with the right MAC", "The rendered iPXE script shows the kernel and image URLs"],
    pitfalls: ["A wrong MAC gets you the unconfigured.ipxe script back — it literally says the node is unknown to Warewulf. That's your fastest MAC-typo detector."],
  },
  {
    id: "a6", part: "Lab A — MacBook VMs", title: "Chainload the node with kexec — your lab netboot", minutes: 30, level: "Hands-on",
    goal: "ww-node running the Warewulf image it fetched over HTTP from the server — the real production boot, minus DHCP/TFTP.",
    body: [
      "A real netboot ends with iPXE downloading the kernel, the image and the system overlay from http://server:9873 and booting them. In the lab you do iPXE's job by hand from inside ww-node with kexec: fetch the same URLs (read them from the iPXE script you curled in A5), load them, execute. Everything after that point — unpacking the image into tmpfs, applying overlays, starting systemd — is the real production boot, unmodified.",
      "The kernel arguments matter: wwid=<MAC> is how the running node identifies itself to wwclient, which then keeps fetching the runtime overlay. Copy the extra KernelArgs from the rendered script too (the defaults are quiet crashkernel=no net.ifnames=1). Save the whole thing as /usr/local/bin/wwboot on the node so re-booting into the Warewulf image is one command.",
      "Watch it happen: the boot console is written to ~/.lima/ww-node/serial.log on the Mac — tail -f it and you'll see the image unpack into RAM and then a normal Rocky boot. That log is also your first stop when a boot goes wrong.",
      "When it's up, reach the node from the server: ssh root@192.168.104.Y. The ssh.authorized_keys overlay (wired up by wwctl configure in A4) puts the server's root key on every node — that is also how you'll reach production nodes. A plain reboot of the VM brings back the Lima Rocky disk, your rescue OS; run wwboot again to go back into the Warewulf image.",
    ],
    commands: [
      { label: "Save the chainload script on ww-node (inside ww-node)", code: "sudo tee /usr/local/bin/wwboot >/dev/null <<'EOF'\n#!/bin/bash\nset -e\nDEV=$(ip -o -4 addr | awk '/192.168.104/ {print $2}')\nMAC=$(cat /sys/class/net/$DEV/address)\nSRV=lima-ww-server.internal\ncurl -fsSL -o /tmp/kernel  http://$SRV:9873/kernel/$MAC\ncurl -fsSL -o /tmp/image   \"http://$SRV:9873/image/$MAC?compress=gz\"\ncurl -fsSL -o /tmp/system  \"http://$SRV:9873/system/$MAC?compress=gz\"\nkexec -l /tmp/kernel --initrd=/tmp/image --initrd=/tmp/system \\\n  --command-line=\"wwid=$MAC quiet crashkernel=no net.ifnames=1\"\nkexec -e\nEOF\nsudo chmod +x /usr/local/bin/wwboot" },
      { label: "Boot and watch", code: "# on the Mac, in another terminal:\ntail -f ~/.lima/ww-node/serial.log\n\n# then inside ww-node:\nsudo wwboot\n\n# once it's up (from ww-server):\nssh root@192.168.104.Y hostname" },
    ],
    checklist: ["wwboot fetched kernel, image and system overlay from :9873", "serial.log shows the image unpacking into tmpfs and Rocky booting", "ssh root@<node-ip> works from the server", "I know that a plain reboot returns to the Lima rescue disk"],
    pitfalls: ["Kernel panic 'Out of memory' while unpacking: the tmpfs root needs RAM. Recreate ww-node with --memory=6 and repeat A3.", "403 Forbidden on the image or overlay URLs: warewulf.conf still has secure: true — set secure: false (lab only) and restart warewulfd."],
  },
  {
    id: "a7", part: "Lab A — MacBook VMs", title: "Overlays: change config without rebuilding", minutes: 35, level: "Hands-on",
    goal: "Deliver a file via an overlay, see it after a re-boot, and break one on purpose.",
    body: [
      "Most 'change a node's config' requests are overlay edits, never image rebuilds. Overlays are directories under /var/lib/warewulf/overlays/ rendered per node at build time; files ending in .ww are Go templates with access to the node's fields. Rebuilding an image is slow; editing an overlay is fast. Prefer overlays for config, images for OS and packages.",
      "Try it: wwctl overlay edit issue /etc/issue opens your copy of the distributed issue overlay (it clones the original, so you can't damage the install). Put a marker line in it, rebuild the overlay, re-run wwboot on the node, and cat /etc/issue. No image rebuild happened anywhere.",
      "Then break it on purpose: add a file at a wrong path or a broken template and observe the failure — a missing file after boot, or an error at overlay build time on the server. Knowing the failure mode is worth more than a clean first try.",
      "Learn the blame tool now: wwctl overlay blame ww-node shows which overlay contributed each file on the node. At takeover time it answers the classic question — 'where did this mystery config file come from?'",
    ],
    commands: [
      { label: "The overlay loop", code: "sudo wwctl overlay edit issue /etc/issue     # uses $EDITOR; add a marker line\nsudo wwctl overlay build\n# re-run wwboot on ww-node (lesson A6), then on the node:\ncat /etc/issue\n\n# back on the server — who wrote each file?\nwwctl overlay blame ww-node | head" },
    ],
    checklist: ["Overlay change visible after re-boot", "No image rebuild was needed", "I deliberately broke and fixed one overlay", "I've used wwctl overlay blame"],
    pitfalls: ["Hand-editing a file on a running node and expecting it to persist — diskless nodes lose everything that isn't in an overlay or a network filesystem at reboot."],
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
