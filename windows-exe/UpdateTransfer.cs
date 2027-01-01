using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;

namespace YanXiaoBei;

// The remote release never supplies a local path, executable name or command.
// The new Setup locates the running pet by PID, prepares the embedded payload,
// and must acknowledge readiness before we allow the current window to close.
internal static class UpdateTransfer
{
    internal sealed class Refused(string message) : Exception(message);

    internal static async Task StartAsync(string version, IProgress<int> progress,
        CancellationToken token, HttpClient? client = null)
    {
        if (ReleaseVersion.Parse(version) is not { } target ||
            ReleaseVersion.Parse(Program.Version) is not { } current || !current.CanUpgradeTo(target))
            throw new InvalidDataException();
        var id = Guid.NewGuid().ToString("N");
        string folder = Path.Combine(Path.GetTempPath(), "BJUT-YanXiaoBei-" + id);
        if (Directory.Exists(folder)) throw new IOException();
        Directory.CreateDirectory(folder);
        string file = Path.Combine(folder, UpdateDownload.SetupName(version));
        string helper = Path.Combine(folder, "Update.exe");
        string? owned = null;
        try
        {
            string digest = await UpdateDownload.FetchAsync(version, file, progress, token, client).ConfigureAwait(false);
            owned = file;
            token.ThrowIfCancellationRequested();
            File.Move(file, helper);
            owned = helper;
            using var image = File.Open(helper, FileMode.Open, FileAccess.Read, FileShare.Read);
            if ((File.GetAttributes(helper) & FileAttributes.ReparsePoint) != 0 ||
                Convert.ToHexString(await SHA256.HashDataAsync(image, token).ConfigureAwait(false)) != digest)
                throw new CryptographicException();
            var metadata = FileVersionInfo.GetVersionInfo(helper);
            if (metadata.ProductVersion != version || metadata.OriginalFilename != Path.GetFileName(file) ||
                metadata.ProductName != "燕小北 · Codex 桌宠" || metadata.CompanyName != "YufeiWang-cn")
                throw new InvalidDataException();

            var info = new ProcessStartInfo(helper)
            {
                UseShellExecute = false, WorkingDirectory = folder, CreateNoWindow = true,
                RedirectStandardInput = true, RedirectStandardOutput = true,
                StandardInputEncoding = new System.Text.UTF8Encoding(false),
                StandardOutputEncoding = System.Text.Encoding.UTF8
            };
            info.ArgumentList.Add("--update");
            info.ArgumentList.Add(Environment.ProcessId.ToString(System.Globalization.CultureInfo.InvariantCulture));
            info.Environment.Remove("YANXIAOBEI_START_READY");
            info.Environment["YANXIAOBEI_LANGUAGE"] = UiText.Language;
            token.ThrowIfCancellationRequested();
            using var child = Process.Start(info) ?? throw new Refused(UiText.Get("无法启动更新程序。"));
            using var budget = CancellationTokenSource.CreateLinkedTokenSource(token);
            budget.CancelAfter(TimeSpan.FromSeconds(90));
            try
            {
                string? response = await child.StandardOutput.ReadLineAsync(budget.Token).ConfigureAwait(false);
                if (response != "READY " + id)
                    throw new Refused(response?.StartsWith("ERROR ", StringComparison.Ordinal) == true
                        ? response[6..] : UiText.Get("更新程序未就绪，请检查系统组件和安装目录。"));
                token.ThrowIfCancellationRequested();
                // Only this final acknowledgement authorizes replacement.
                child.StandardInput.WriteLine("APPLY " + id);
                child.StandardInput.Flush();
                owned = null;
            }
            catch
            {
                try { child.StandardInput.Close(); } catch (IOException) { }
                // On EOF the helper discards its staging directory. Never force
                // terminate an installer that might own a rollback transaction.
                if (!child.WaitForExit(6000))
                {
                    // PowerShell may still be starting. Give it a chance to take
                    // responsibility, or remove our file if that start failed.
                    using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(25));
                    try { await child.WaitForExitAsync(cleanup.Token).ConfigureAwait(false); }
                    catch (OperationCanceledException) { owned = null; }
                }
                throw;
            }
        }
        finally
        {
            if (owned != null || !File.Exists(helper))
            {
                try
                {
                    if ((File.GetAttributes(folder) & FileAttributes.ReparsePoint) == 0)
                    {
                        if (owned != null) File.Delete(owned);
                        Directory.Delete(folder, false);
                    }
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
            }
        }
    }
}
