using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Threading;

namespace YanXiaoBei.Setup;

// A loaded EXE cannot remove itself on Windows. The system host waits on a
// handle to the exact running image. No generated scripts, command interpolation,
// scheduled tasks, elevated operations or reboot are needed.
internal static class TempCleanup
{
    internal const string Prefix = "BJUT-YanXiaoBei-";
    private const string Command = """
-NoLogo -NoProfile -NonInteractive -Command "
$ErrorActionPreference = 'Stop'
$id = $env:YXB_TEMP_ID
$name = $env:YXB_TEMP_IMAGE
if ($id -cnotmatch '\A[0-9a-f]{32}\z' -or $name -cnotin @('Uninstall.exe','Update.exe')) { exit 2 }
$folder = [IO.Path]::Combine([IO.Path]::GetTempPath(), 'BJUT-YanXiaoBei-' + $id)
$file = [IO.Path]::Combine($folder, $name)
function Confirm-YanXiaoBeiTarget {
    $current = [IO.DirectoryInfo]::new($folder)
    while ($null -ne $current) {
        if (!$current.Exists -or ($current.Attributes -band [IO.FileAttributes]::ReparsePoint)) { exit 3 }
        $current = $current.Parent
    }
    $item = [IO.FileInfo]::new($file)
    if (!$item.Exists -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { exit 3 }
    return $item
}
$owner = [Diagnostics.Process]::GetProcessById([int]$env:YXB_TEMP_PID)
if ($owner.StartTime.ToUniversalTime().Ticks -ne [long]$env:YXB_TEMP_START -or
    [IO.Path]::GetFullPath($owner.MainModule.FileName) -ine $file) { exit 4 }
$original = Confirm-YanXiaoBeiTarget
$lock = [IO.File]::Open($file, 'Open', 'Read', 'Read')
try {
    $ready = [Threading.EventWaitHandle]::OpenExisting('Local\YanXiaoBei-Cleanup-' + $id)
    [void]$ready.Set()
    $ready.Dispose()
    if (!$owner.WaitForExit(86400000)) { exit 5 }
} finally {
    $lock.Dispose()
    $owner.Dispose()
}
for ($attempt = 0; $attempt -lt 50; $attempt++) {
    $item = Confirm-YanXiaoBeiTarget
    if ($item.CreationTimeUtc -ne $original.CreationTimeUtc -or $item.Length -ne $original.Length) { exit 6 }
    try { [IO.File]::Delete($file); break } catch { [Threading.Thread]::Sleep(100) }
}
if ([IO.File]::Exists($file)) { exit 7 }
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    if ([IO.File]::GetAttributes($folder) -band [IO.FileAttributes]::ReparsePoint) { exit 8 }
    try { [IO.Directory]::Delete($folder, $false); exit 0 } catch { [Threading.Thread]::Sleep(100) }
}
exit 9
"
""";

    internal static string Check(string directory, string fileName)
    {
        string name = Path.GetFileName(directory);
        if ((fileName != "Uninstall.exe" && fileName != "Update.exe") ||
            !name.StartsWith(Prefix, StringComparison.Ordinal) ||
            !Guid.TryParseExact(name.Substring(Prefix.Length), "N", out var guid) ||
            name != Prefix + guid.ToString("N") ||
            !string.Equals(Path.GetFullPath(directory), Path.Combine(Path.GetTempPath(), name), StringComparison.OrdinalIgnoreCase))
            throw new IOException(UiText.Get("燕小北临时程序位置异常，已停止操作。"));
        for (var dir = new DirectoryInfo(directory); dir != null; dir = dir.Parent)
            if (!dir.Exists || (dir.Attributes & FileAttributes.ReparsePoint) != 0)
                throw new IOException(UiText.Get("临时目录无效或含有链接，已停止操作。"));
        return guid.ToString("N");
    }

    internal static void Schedule(string directory, string fileName)
    {
        string id = Check(directory, fileName);
        string path = Path.Combine(directory, fileName);
        if (!string.Equals(Path.GetFullPath(path), Assembly.GetExecutingAssembly().Location, StringComparison.OrdinalIgnoreCase) ||
            (File.GetAttributes(path) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
            throw new IOException(UiText.Get("燕小北临时程序与当前进程不匹配。"));

        using var owner = Process.GetCurrentProcess();
        using var ready = new EventWaitHandle(false, EventResetMode.ManualReset,
            @"Local\YanXiaoBei-Cleanup-" + id, out bool created);
        if (!created) throw new IOException(UiText.Get("临时程序已在使用中。"));
        var info = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"), Command)
        {
            UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden,
            WorkingDirectory = Environment.SystemDirectory
        };
        info.EnvironmentVariables["YXB_TEMP_ID"] = id;
        info.EnvironmentVariables["YXB_TEMP_IMAGE"] = fileName;
        info.EnvironmentVariables["YXB_TEMP_PID"] = owner.Id.ToString(CultureInfo.InvariantCulture);
        info.EnvironmentVariables["YXB_TEMP_START"] = owner.StartTime.ToUniversalTime().Ticks.ToString(CultureInfo.InvariantCulture);
        using var cleaner = Process.Start(info);
        var watch = Stopwatch.StartNew();
        while (!ready.WaitOne(100))
            if (cleaner.HasExited || watch.ElapsedMilliseconds >= 20000)
                throw new IOException(UiText.Get("无法启动临时文件清理，请检查 Windows PowerShell 是否可用后重试。"));
    }
}
