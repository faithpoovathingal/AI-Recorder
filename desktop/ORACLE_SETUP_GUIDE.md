# Oracle Cloud Server — What I Need From You

To wire up cloud sync (Phone → Oracle → PC), I need **4 things**. Here's exactly where to find each one.

---

## 1. Public IP Address of the VM

**Where to find it:**
1. Go to https://cloud.oracle.com → log in
2. Click the **☰ menu** (top-left) → **Compute** → **Instances**
3. Click your VM instance name
4. In the **Instance details** page, look under **Instance access** → **Public IP address**
   - It looks like `152.67.123.45` or `140.238.x.x`

Copy that IP.

---

## 2. SSH Username

Almost always one of these depending on the image you picked:

| Image you chose when creating the VM | SSH username |
|---|---|
| **Ubuntu** (canonical) | `ubuntu` |
| **Oracle Linux** | `opc` |
| **CentOS** | `cloud-user` |

You can also see it on the same Instance details page — look for **"Username"** under Instance access, or check the SSH command shown in the console (it shows something like `ssh ubuntu@152.67.123.45`).

---

## 3. SSH Authentication Method

You need one of these to log into the VM:

**Option A — SSH key file (.key / .pem):**
- When you created the VM, Oracle asked you to download an SSH key pair
- Look in your Downloads folder for a file like `ssh-key-2026-xx-xx.key` or similar
- If you have it: tell me the full path (e.g., `C:\Users\White\Downloads\ssh-key-2026-11-10.key`)

**Option B — Password (if you set one):**
- Tell me the username and we'll use password login

**Not sure if you have the key?** Run this in PowerShell/CMD:
```
dir C:\Users\White\*.key C:\Users\White\Downloads\*.key C:\Users\White\Downloads\*.pem 2>nul
```

---

## 4. Open Network Ports (Security List)

Oracle VMs block all incoming traffic by default. I need these 2 ports opened:

| Port | Purpose |
|---|---|
| **22** | SSH (probably already open) |
| **8972** | Our sync API (phone + PC connect here) |

**How to check / open:**
1. In the Oracle Cloud console → **☰** → **Networking** → **Virtual cloud networks**
2. Click your VCN → click your **subnet**
3. Click the **Security List** (usually named "Default Security List for …")
4. Look at **Ingress Rules** — do you see a rule for port `22`? For port `8972`?
5. If port 8972 is missing → click **Add Ingress Rules** → add:
   - Source CIDR: `0.0.0.0/0`
   - IP Protocol: `TCP`
   - Destination Port Range: `8972`
   - Click **Add Ingress Rules**

*(Don't worry about "0.0.0.0/0 = open to world" — our API requires a secret key, so it's safe.)*

---

## Quick Checklist — Reply With This

```
Oracle Public IP:      _______________
SSH Username:          ubuntu / opc / _______________
SSH Key file path:     _______________  (or "password login")
Port 8972 opened:      Yes / No / Not sure
Ubuntu/Oracle Linux:   Ubuntu 22.04 / Oracle Linux 9 / _______________  (optional, nice to know)
```

---

## What I'll Do Once You Reply

1. SSH into the VM and install Node.js + our sync API
2. Set up SQLite database + a folder for transcript files
3. Generate a secure API key and give you a short code to paste into the phone app + PC app
4. Test the whole chain: **Phone → Oracle → PC Companion**
5. Update the Android app + Companion app to use cloud sync instead of Wi-Fi direct
6. Rebuild both and install

No Oracle account passwords are needed — just the 4 items above.
