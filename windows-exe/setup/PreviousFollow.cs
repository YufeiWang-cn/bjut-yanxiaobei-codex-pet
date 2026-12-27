using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading;

namespace YanXiaoBei.Setup;

internal sealed partial class Migration
{
    // Only the entry path and fingerprints go into the existing per-user install
    // record. Never replay a command, working directory or .lnk from the registry.
    internal const string PreviousValue = "PreviousFollowV1";
    internal bool KeepPrevious { get; private set; }
    internal string[] Previous { get; private set; }
    internal string FollowResult { get; private set; }

    private static readonly string[] ScriptFiles =
    {
        "Start.vbs", "Launch.ps1", "CodexPetWatcher.ps1", "CodexDesktop.ps1",
        "Runtime.ps1", "CodexQuotaPet.ps1", "BridgeSupervisor.ps1", "Configure-Autostart.ps1",
        "MainWindow.xaml", "animation-timing.json", "quota-bridge.js", "platform-paths.js", "activity-state.js",
        "update-check.js", "Get-ReleaseJson.ps1"
    };
    private static readonly string[] PortableFiles =
    {
        "YanXiaoBei.exe", @"runtime\node.exe", @"runtime\quota-bridge.js",
        @"runtime\platform-paths.js", @"runtime\activity-state.js"
    };

    private static ProcessStartInfo WatchCommand(string entry)
    {
        bool script = entry.EndsWith(@"\windows-companion\Start.vbs", StringComparison.OrdinalIgnoreCase);
        var info = new ProcessStartInfo(script ? Path.Combine(Environment.SystemDirectory, "wscript.exe") : entry,
            script ? "\"" + entry + "\" watch" : "--watch")
        {
            UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Path.GetDirectoryName(entry)
        };
        info.EnvironmentVariables.Remove("YANXIAOBEI_DATA_DIR");
        return info;
    }

    private static bool Unavailable(Exception error) => error is IOException or ArgumentException
        or UnauthorizedAccessException or NotSupportedException or Win32Exception or COMException
        or System.Security.SecurityException or CryptographicException;

    // Reject relative, remote, alternate-stream and redirected paths before opening files.
    // The setup directory itself will be removed and cannot serve as a fallback.
    private string[] Capture(string entry)
    {
        try
        {
            if (string.IsNullOrEmpty(entry) || entry.Length < 4 || entry.Length >= 260 ||
                entry[1] != ':' || entry[2] != '\\' || entry.IndexOf(':', 2) >= 0 ||
                entry.IndexOfAny(Path.GetInvalidPathChars()) >= 0 || Path.GetFullPath(entry) != entry ||
                entry.StartsWith(Path.GetDirectoryName(exe) + "\\", StringComparison.OrdinalIgnoreCase) ||
                new DriveInfo(entry.Substring(0, 3)).DriveType != DriveType.Fixed) return null;
            bool script = entry.EndsWith(@"\windows-companion\Start.vbs", StringComparison.OrdinalIgnoreCase);
            if (!script && !entry.EndsWith(@"\YanXiaoBei.exe", StringComparison.OrdinalIgnoreCase)) return null;
            string folder = Path.GetDirectoryName(entry);
            CheckDirectory(folder);
            string home = script ? Path.GetDirectoryName(folder) : folder;
            if (string.IsNullOrEmpty(home)) return null;
            string stamp = Path.Combine(home, "VERSION.txt");
            if (!PlainFile(stamp) || new FileInfo(stamp).Length > 80) return null;
            string version = File.ReadAllText(stamp).Trim();
            if (ReleaseVersion.Parse(version) is not { } parsed || (script && !parsed.Stable)) return null;
            if (!script)
            {
                CheckDirectory(Path.Combine(folder, "runtime"));
                if (!PlainFile(entry)) return null;
                var meta = FileVersionInfo.GetVersionInfo(entry);
                if (meta.ProductName != "BJUT 燕小北" || meta.OriginalFilename != "YanXiaoBei.dll" ||
                    meta.ProductVersion != version) return null;
            }
            var scriptVersion = script ? new Version(version) : null;
            var record = new List<string> { entry, version };
            using var sha = SHA256.Create();
            foreach (string name in script ? ScriptFiles : PortableFiles)
            {
                string path = Path.Combine(folder, name);
                // Use the layout that shipped with this script version.
                if (script && (name == "BridgeSupervisor.ps1" && scriptVersion < new Version(0, 2, 8)
                    || (name == "update-check.js" || name == "Get-ReleaseJson.ps1") && scriptVersion < new Version(0, 2, 4)))
                {
                    if (!PlainFile(path)) { record.Add("absent"); continue; }
                }
                if (!PlainFile(path)) return null;
                using var stream = File.OpenRead(path);
                if (stream.Length == 0 || stream.Length > (name.EndsWith(".exe") ? 256L : 8L) * 1024 * 1024)
                    return null;
                record.Add(Convert.ToBase64String(sha.ComputeHash(stream)));
            }
            return record.ToArray();
        }
        catch (Exception ex) when (Unavailable(ex)) { return null; }
    }

    private bool Matches(string[] record) =>
        (record.Length == ScriptFiles.Length + 2 || record.Length == PortableFiles.Length + 2) &&
        Capture(record[0]) is { } current && current.SequenceEqual(record);

    // Called after the install transaction is final and the pet mutex has been
    // released. A watcher can now start a pet if Codex is already running.
    internal string ResumePrevious()
    {
        if (Previous == null) return FollowResult;
        const string later = "旧版跟随入口已恢复，启动可能稍有延迟。若未生效，请在下次登录后确认。";
        try
        {
            CheckDirectory(startup);
            CheckDirectory(data);
            if (!PlainFile(enabled) || Inspect(shortcut, out string entry) != Link.OtherPet ||
                !string.Equals(entry, Previous[0], StringComparison.OrdinalIgnoreCase))
                return "跟随设置已变更，未启动旧版。请在旧版中核对跟随选项。";
            if (!Matches(Previous)) return "旧版程序已变化，未立即启动。请核对旧目录并重新设置跟随。";
            if (isolated) return later;
            using var process = Process.Start(WatchCommand(entry));
            var watch = Stopwatch.StartNew();
            while (watch.ElapsedMilliseconds < 4500)
            {
                if (Mutex.TryOpenExisting(Watcher, out var mutex))
                {
                    mutex.Dispose();
                    return "已恢复旧版的“跟随 Codex 启动”。";
                }
                Thread.Sleep(100);
            }
        }
        catch (Exception ex) when (Unavailable(ex) || ex is InvalidOperationException) { }
        return later;
    }
}
