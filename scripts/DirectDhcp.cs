using System;
using System.Net;
using System.Net.Sockets;

public static class DirectDhcp {
    public static void Run(int index, string stopFile, int parentPid) {
        byte[] server = {192,168,247,1}, lease = {192,168,247,2};
        var destination = new IPEndPoint(IPAddress.Parse("192.168.247.255"), 68);
        using (var parent = System.Diagnostics.Process.GetProcessById(parentPid))
        using (var socket = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp)) {
            socket.ExclusiveAddressUse = true;
            socket.EnableBroadcast = true;
            socket.ReceiveTimeout = 1000;
            socket.SetSocketOption(SocketOptionLevel.IP, SocketOptionName.PacketInformation, true);
            socket.Bind(new IPEndPoint(IPAddress.Any, 67));
            System.IO.File.WriteAllText(stopFile + ".ready", "");
            while (!System.IO.File.Exists(stopFile + ".serve"))
            {
                if (parent.HasExited || System.IO.File.Exists(stopFile)) return;
                System.Threading.Thread.Sleep(100);
            }
            var request = new byte[1500];
            while (!parent.HasExited && !System.IO.File.Exists(stopFile)) {
                EndPoint peer = new IPEndPoint(IPAddress.Any, 0);
                SocketFlags flags = SocketFlags.None;
                IPPacketInformation packet;
                int size;
                try { size = socket.ReceiveMessageFrom(request, 0, request.Length, ref flags, ref peer, out packet); }
                catch (SocketException error) {
                    if (error.SocketErrorCode == SocketError.TimedOut) continue;
                    throw;
                }
                if (packet.Interface != index || ((IPEndPoint)peer).Port != 68 || size < 244 ||
                    request[0] != 1 || request[1] != 1 || request[2] != 6 ||
                    BitConverter.ToString(request, 236, 4) != "63-82-53-63") continue;
                byte type = 0;
                int selected = -1, wanted = 12;
                for (int p = 240; p < size;) {
                    byte option = request[p++];
                    if (option == 255) break;
                    if (option == 0) continue;
                    if (p == size) break;
                    int length = request[p++];
                    if (p + length > size) break;
                    if (option == 53 && length == 1) type = request[p];
                    if (option == 54 && length == 4) selected = p;
                    if (option == 50 && length == 4) wanted = p;
                    p += length;
                }
                if (type != 1 && type != 3) continue;
                if (selected >= 0 && !Matches(request, selected, server)) continue;
                byte response = type == 1 ? (byte)2 : Matches(request, wanted, lease) ? (byte)5 : (byte)6;
                var reply = new byte[300];
                Array.Copy(request, reply, 12);
                Array.Copy(request, 28, reply, 28, 16);
                Array.Copy(request, 236, reply, 236, 4);
                reply[0] = 2;
                if (response != 6) lease.CopyTo(reply, 16);
                byte[] options = {53,1,response,54,4,192,168,247,1,1,4,255,255,255,0,51,4,0,0,0,120,255};
                options.CopyTo(reply, 240);
                socket.SendTo(reply, destination);
                if (response == 5)
                    System.IO.File.WriteAllText(stopFile + ".ack", BitConverter.ToString(request, 28, 6));
                Console.WriteLine("{0} 192.168.247.2 {1}", response == 2 ? "OFFER" : response == 5 ? "ACK" : "NAK", BitConverter.ToString(request,28,6));
            }
        }
    }
    static bool Matches(byte[] packet, int offset, byte[] address) {
        for (int i = 0; i < 4; i++) if (packet[offset+i] != address[i]) return false;
        return true;
    }
}
