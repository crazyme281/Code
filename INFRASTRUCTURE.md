# Cyber Range hosting decision (26 December 2026)

**Selected: Proxmox VE (KVM) on one rented Hetzner AX42** (8 cores, 64 GB RAM, NVMe). Needs the owner's approval to order.
**Cost:** about US$106/month plus US$52 setup, before VAT ([aggregator, checked 25 Dec](https://hostoptix.com/provider/hetzner)); confirm on Hetzner's site, as published figures differ and prices changed in 2026.
**Capacity (estimate, not load-tested):** 10 concurrent labs to start (Kali 2 GB plus two 512 MB targets each).

| Option | Cost | Isolation | Admin effort | Scaling and availability |
|---|---|---|---|---|
| Proxmox on dedicated server (chosen) | Low, fixed | Full VMs | Medium | Add nodes; one server is a single point of failure |
| Cloud KVM with nested virtualisation | Usage-based, higher | Full VMs | High | Easy; performance overhead |
| A cloud instance per student | Highest at steady use | Strong | Medium | Very elastic |
| Kubernetes containers | Low | Weak for exploitation labs | High | Good |
| Managed virtual lab service | Highest | Strong | Low | Vendor-managed; lock-in |

Setup costs: dedicated has a small one-off fee; the cloud options usually have none. The dedicated server adds distance latency for some students; test from their location.

## Architecture
Vercel (web) → Supabase (auth, data, `labs` function) → provisioner service on a small HTTPS endpoint → Proxmox API over a private network. Proxmox's management UI is never public.

## Activation steps
1. Order the server, install Proxmox VE, firewall management to a VPN.
2. Build templates: Kali and targets, with a clean snapshot.
3. **Still to be written:** the provisioner and terminal gateway, with this contract (Bearer LAB_API_KEY):
   - `POST /sessions {id, template, expires_at}`: linked clones on a new isolated network with no uplink; CPU, RAM, disk limits; deletes itself at expiry.
   - `POST /sessions/{id}/reset`: roll back to snapshot. `DELETE /sessions/{id}`: destroy (succeed if absent).
   - `GET /s/{id}?exp&sig`: verify HMAC-SHA256 of `id.exp` with LAB_TOKEN_SECRET, reject expired or reused links, set its own session cookie, serve a WebSocket terminal (ttyd or xterm.js).
4. In Supabase function secrets set LAB_API_URL, LAB_API_KEY, LAB_TERMINAL_URL, LAB_TOKEN_SECRET, LAB_CAPACITY, APP_ORIGIN.
5. Run isolation tests (no internet, host or cross-lab access) before students use it.

## Vercel
Import the repository, set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (publishable key only), deploy a preview first, then add its `/account` URL to Supabase Auth redirects. Commit the package-lock.json from your first install.
