using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;

namespace YanXiaoBei;

// Only known, byte-identical copies of the five WPF extraction files can be
// retired. No recursive deletion, custom extraction roots or app paths.
internal static class RuntimeCache
{
    private static readonly string[] Files =
        ["D3DCompiler_47_cor3.dll", "PenImc_cor3.dll", "PresentationNative_cor3.dll",
         "vcruntime140_cor3.dll", "wpfgfx_cor3.dll"];

    internal static void PruneOldCopies()
    {
        try
        {
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("DOTNET_BUNDLE_EXTRACT_BASE_DIR"))) return;
            using var self = Process.GetCurrentProcess();
            var module = self.Modules.Cast<ProcessModule>().FirstOrDefault(m =>
                string.Equals(m.ModuleName, "PresentationNative_cor3.dll", StringComparison.OrdinalIgnoreCase));
            if (module == null) return;
            string root = Path.Combine(Path.GetTempPath(), ".net", "YanXiaoBei");
            string? current = Path.GetDirectoryName(module.FileName);
            if (current != null) Prune(root, current, DateTime.UtcNow);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or
            System.ComponentModel.Win32Exception or InvalidOperationException or System.Security.SecurityException) { }
    }

    private static bool Recognized(DirectoryInfo dir, string root) =>
        string.Equals(dir.Parent?.FullName, root, StringComparison.OrdinalIgnoreCase) &&
        dir.Name.Length == 12 && dir.Name.All(c => char.IsAsciiLetterOrDigit(c) || c is '_' or '-') &&
        dir.Exists && !dir.Attributes.HasFlag(FileAttributes.ReparsePoint);

    private static bool Complete(DirectoryInfo dir, IReadOnlyDictionary<string, long>? lengths = null)
    {
        var entries = dir.EnumerateFileSystemInfos().Take(Files.Length + 1).ToArray();
        return entries.Length == Files.Length && entries.All(e => e is FileInfo file &&
            (e.Attributes & (FileAttributes.ReparsePoint | FileAttributes.ReadOnly)) == 0 &&
            Files.Contains(e.Name, StringComparer.OrdinalIgnoreCase) &&
            (lengths == null || lengths[e.Name] == file.Length));
    }

    private static byte[] Hash(string path, FileShare share)
    {
        using var file = File.Open(path, FileMode.Open, FileAccess.Read, share);
        return SHA256.HashData(file);
    }

    private static void Prune(string root, string current, DateTime now)
    {
        var active = new DirectoryInfo(current);
        if (!Recognized(active, root)) return;
        Setup.InstallIdentity.SafeFolder(root);
        if (!Complete(active)) return;
        // A different runtime build often has different sizes. Filter by metadata
        // before spending the two hash comparisons. Rotate the first candidate
        // so busy files and same-size mismatches cannot starve later copies.
        var lengths = Files.ToDictionary(f => f, f => FileAt(active, f).Length, StringComparer.OrdinalIgnoreCase);
        var candidates = new List<DirectoryInfo>();
        foreach (var other in new DirectoryInfo(root).EnumerateDirectories())
        {
            try
            {
                if (!Recognized(other, root) || string.Equals(active.Name, other.Name, StringComparison.OrdinalIgnoreCase)
                    || other.LastWriteTimeUtc > now.AddDays(-7) || !Complete(other, lengths)) continue;
                candidates.Add(other);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
        if (candidates.Count == 0) return;
        int start = (int)(now.Ticks / TimeSpan.TicksPerSecond % candidates.Count);
        var hashes = Files.Select(f => Hash(Path.Combine(current, f), FileShare.ReadWrite | FileShare.Delete)).ToArray();
        for (int n = 0; n < Math.Min(2, candidates.Count); n++)
        {
            var other = candidates[(start + n) % candidates.Count];
            try
            {
                Setup.InstallIdentity.SafeFolder(other.FullName);
                if (!Complete(other, lengths) || !Files.Select((f, i) =>
                    Hash(FileAt(other, f).FullName, FileShare.None).SequenceEqual(hashes[i])).All(equal => equal)) continue;
                foreach (string file in Files)
                {
                    var target = FileAt(other, file);
                    if (Setup.InstallIdentity.Regular(target.FullName)) target.Delete();
                }
                other.Delete(false);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
        static FileInfo FileAt(DirectoryInfo dir, string name) => new(Path.Combine(dir.FullName, name));
    }

    internal static void Test(string folder)
    {
        var root = Directory.CreateDirectory(Path.Combine(folder, "mock-runtime"));
        var now = DateTime.UtcNow;
        DirectoryInfo Build(string name, bool recent = false)
        {
            var dir = root.CreateSubdirectory(name);
            foreach (var file in Files) File.WriteAllText(Path.Combine(dir.FullName, file), file);
            if (!recent) dir.LastWriteTimeUtc = now.AddDays(-9);
            return dir;
        }
        var active = Build("active_01234");
        var recent = Build("recent_01234", true);
        var backup = Build("backup_01234");
        File.WriteAllText(Path.Combine(backup.FullName, "note.txt"), "keep");
        backup.LastWriteTimeUtc = now.AddDays(-9);
        var stale = Build("oldcopy12345");
        var unknown = Build("foreign");
        var different = Build("changed12345");
        File.WriteAllText(Path.Combine(different.FullName, Files[0]), "different");
        different.LastWriteTimeUtc = now.AddDays(-9);
        Prune(root.FullName, active.FullName, now);
        SelfTest.Require(!Directory.Exists(stale.FullName) &&
            new[] { active, recent, backup, unknown, different }.All(dir => dir.GetFiles().Length >= Files.Length),
            "cache pruning must retain the active, fresh, mixed, unrecognized and modified directories");
        using var locked = File.Open(Path.Combine(active.FullName, Files[0]), FileMode.Open, FileAccess.Read, FileShare.Read);
        var busy = Build("locked_01234");
        using var busyFile = File.Open(Path.Combine(busy.FullName, Files[^1]), FileMode.Open, FileAccess.Read, FileShare.None);
        Prune(root.FullName, active.FullName, now);
        SelfTest.Require(busy.GetFiles().Length == Files.Length, "locked cache partially removed");
        var changed = Build("modified_123");
        File.WriteAllText(Path.Combine(changed.FullName, Files[0]), new string('x', Files[0].Length));
        changed.LastWriteTimeUtc = now.AddDays(-9);
        var extra = new[] { Build("extra_123456"), Build("extra_223456"), Build("extra_323456") };
        Prune(root.FullName, active.FullName, now);
        SelfTest.Require(extra.Any(d => Directory.Exists(d.FullName)), "removed more than two copies in one pass");
        // Cycle through every offset even when earlier candidates disappear.
        for (int i = 1; i <= 15 && extra.Any(d => Directory.Exists(d.FullName)); i++)
            Prune(root.FullName, active.FullName, now.AddSeconds(i));
        SelfTest.Require(extra.All(d => !Directory.Exists(d.FullName)) &&
            new[] { active, busy, changed, different }.All(d => d.GetFiles().Length == Files.Length),
            "modified or locked copies must not block cleanup of later duplicates");
    }
}
