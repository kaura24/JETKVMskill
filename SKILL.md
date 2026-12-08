---
name: jetkvm-local-access
description: Set up and verify direct Ethernet access to a JetKVM from a Windows PC using a local DHCP lease. Use when the user wants JetKVM's management page or HDMI video over a direct cable without sharing the PC's internet connection.
---

Identify the dedicated Ethernet adapter connected only to JetKVM. Confirm it is up, and confirm the host's internet uses a separate interface. Do not enable Internet Connection Sharing, routing, or a default gateway on the dedicated link.

The bundled Windows helper targets an NX USB Ethernet adapter by default. For another Windows laptop, use Get-NetAdapter to identify the dedicated port and pass its exact Name in -AdapterName. Check the test subnet before running. Confirm the subnet is free and that the adapter currently uses automatic IPv4. The helper configures 192.168.247.1/24 on the host and offers 192.168.247.2 to the directly connected client. It installs a temporary DHCP firewall rule for that adapter and filters incoming DHCP by interface. Use only with a dedicated one-device cable.

Run scripts/Test-DirectDhcp.ps1 -KeepOpen in a visible elevated Windows PowerShell console. It briefly restarts the dedicated Ethernet port to prompt a new DHCP request. Leave the console open during use. Press Q in the console for normal shutdown and restoration of the original DHCP configuration. If the process is terminated abruptly, inspect the dedicated adapter and the temporary JetKVM firewall rule before retrying; Windows settings may need manual cleanup.

Verify the lease or neighbor entry and fetch the JetKVM page locally with curl.exe --compressed --noproxy '*' --max-time 5 http://192.168.247.2/. Confirm the JetKVM title. An HTTP response verifies page access, while a browser check is needed to verify HDMI video. Verify keyboard or mouse input with an observed on-screen change before claiming remote input works. Session takeover interrupts the existing controller.
