using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;

internal static class JetKvmConnect
{
    private static int Main()
    {
        Console.Title = "JetKVM Connect";
        using (var mutex = new Mutex(false, @"Global\JetKVM-Connect-DHCP"))
        {
            bool entered;
            try { entered = mutex.WaitOne(0); }
            catch (AbandonedMutexException) { entered = true; }
            if (!entered)
            {
                Console.WriteLine("JetKVM Connect is already running. Use the existing console.");
                Thread.Sleep(2500);
                return 1;
            }
            try { return Run(); }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static int Run()
    {
        string folder = Path.Combine(Path.GetTempPath(), "JetKVM-" + Guid.NewGuid().ToString("N"));
        int result = 1;
        try
        {
            Directory.CreateDirectory(folder);
            Extract("Test-DirectDhcp.ps1", folder);
            Extract("DirectDhcp.cs", folder);
            var start = new ProcessStartInfo(
                Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
                "-NoProfile -ExecutionPolicy Bypass -File \"" +
                Path.Combine(folder, "Test-DirectDhcp.ps1") + "\" -KeepOpen");
            start.UseShellExecute = false;
            using (Process worker = Process.Start(start))
            {
                worker.WaitForExit();
                result = worker.ExitCode;
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
        }
        finally
        {
            if (Directory.Exists(folder))
                Directory.Delete(folder, true);
        }

        if (result != 0 && !Console.IsInputRedirected)
        {
            Console.WriteLine("Press Enter to close.");
            Console.ReadLine();
        }
        return result;
    }

    private static void Extract(string name, string folder)
    {
        using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (FileStream target = File.Create(Path.Combine(folder, name)))
            source.CopyTo(target);
    }
}
