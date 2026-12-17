---
name: "jetkvm-local-access"
description: "Set up and verify direct Ethernet access to a JetKVM from a Windows PC using a local DHCP lease. Use for the JetKVM management page or HDMI video over a dedicated cable without sharing the PC's internet connection. For remote input verification, use the linked pointer skill."
---

Identify the Ethernet adapter connected only to the JetKVM. Confirm that the link is up, the PC uses a separate interface for internet access, and the dedicated adapter has no default gateway. Leave Internet Connection Sharing and routing disabled for this link.

Use `JetKVM-Connect.exe` for the default NX USB2.0 Fast Ethernet adapter. Build it with `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Build-Launcher.ps1` from the repository root. The build uses the Windows .NET Framework compiler and embeds the DHCP helper and its C# source in the EXE.

For a different dedicated adapter, get its exact name with `Get-NetAdapter`. In an elevated Windows PowerShell console run `& .\scripts\Test-DirectDhcp.ps1 -KeepOpen -AdapterName 'Ethernet 2'`, replacing `Ethernet 2` with the actual name.

The helper uses `192.168.247.1/24` on the PC and leases `192.168.247.2` to the JetKVM. It checks for an existing listener on UDP 67 before changing the adapter and verifies that the worker has bound the port. It temporarily allows DHCP on the dedicated adapter and restarts the link to prompt a request.

Keep the console open while using the JetKVM. Press `Q` to stop the DHCP worker and restore any IPv4 settings changed by the helper. The EXE rejects duplicate launches. If UDP 67 is already in use, identify its owner with `Get-NetUDPEndpoint -LocalPort 67` and close the previous JetKVM window if it owns the port. If the USB adapter is removed during cleanup, reconnect the original adapter and check that its IPv4 configuration matches the settings from before the run.

The helper reports success after sending a DHCP ACK and seeing a JetKVM title at `http://192.168.247.2/`. For an independent check, run `curl.exe --compressed --noproxy '*' --max-time 5 http://192.168.247.2/`. Verify HDMI video in the browser and confirm keyboard or mouse input with an observed on-screen change. Taking over a session interrupts the existing controller.

## Verify input after connecting

Use [JetKVM pointer verification](skills/jetkvm-pointer-verify/SKILL.md) for multi-monitor alignment, relative USB HID input and application-level evidence. The pointer module is separate from this Windows DHCP helper: it does not change the Ethernet configuration or enable Internet Connection Sharing. The optional Mac recovery notes apply only to a separate, approved setup.

Offline tests from the repository root (Node.js 18+, no device required):

```sh
node skills/jetkvm-pointer-verify/scripts/verify.mjs --test
node skills/jetkvm-pointer-verify/scripts/test-fast.cjs
```
