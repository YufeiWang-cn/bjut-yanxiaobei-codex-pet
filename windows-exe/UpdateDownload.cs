using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;

namespace YanXiaoBei;

internal static class UpdateDownload
{
    private const int ManifestLimit = 64 * 1024;
    private const int SetupLimit = 256 * 1024 * 1024;
    private static readonly HttpClient Client = new(new HttpClientHandler
    {
        AllowAutoRedirect = false,
        UseCookies = false
    }) { Timeout = Timeout.InfiniteTimeSpan };

    // Match the running payload, including x64 emulation on an ARM PC.
    internal static string Arch => System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture switch
    {
        System.Runtime.InteropServices.Architecture.Arm64 => "arm64",
        System.Runtime.InteropServices.Architecture.X64 => "x64",
        _ => throw new PlatformNotSupportedException()
    };
    internal static string SetupName(string version) => $"YanXiaoBei-{version}-win-{Arch}-Setup.exe";

    internal static async Task ProbeAsync(string version, CancellationToken token, HttpClient? client = null)
    {
        if (ReleaseVersion.Parse(Program.Version) is not { Stable: false } current ||
            ReleaseVersion.Parse(version) is not { } next || !current.CanUpgradeTo(next))
            throw new InvalidDataException();
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(token);
        budget.CancelAfter(TimeSpan.FromSeconds(7));
        var prefix = $"{Updates.Releases}/download/v{version}/";
        var file = SetupName(version);
        using var manifest = new MemoryStream();
        await TransferAsync(client ?? Client, prefix + "SHA256SUMS.txt", manifest, ManifestLimit, null, budget,
            probe: true).ConfigureAwait(false);
        Checksum(manifest.ToArray(), file);
        await TransferAsync(client ?? Client, prefix + file, Stream.Null, SetupLimit, null, budget,
            probe: true, head: true).ConfigureAwait(false);
    }

    internal static async Task<string> FetchAsync(string version, string destination, IProgress<int> progress,
        CancellationToken token, HttpClient? client = null)
    {
        token.ThrowIfCancellationRequested();
        string file = SetupName(version);
        if (ReleaseVersion.Parse(Program.Version) is not { } current ||
            ReleaseVersion.Parse(version) is not { } next || !current.CanUpgradeTo(next) ||
            !Path.IsPathFullyQualified(destination) || Path.GetFileName(destination) != file)
            throw new InvalidDataException();

        var folder = Path.GetDirectoryName(destination)!;
        if ((File.GetAttributes(folder) & FileAttributes.ReparsePoint) != 0 ||
            File.Exists(destination) || Directory.Exists(destination)) throw new IOException();

        string prefix = $"{Updates.Releases}/download/v{version}/";
        progress.Report(0);
        using var manifest = new MemoryStream();
        await ReceiveAsync(client ?? Client, prefix + "SHA256SUMS.txt", manifest, ManifestLimit, null, token)
            .ConfigureAwait(false);
        var expected = Checksum(manifest.ToArray(), file);

        // A cancelled or failed transfer must never publish an executable.
        var partial = Path.Combine(folder, Guid.NewGuid().ToString("N") + ".part");
        bool created = false;
        try
        {
            using (var stream = new FileStream(partial, FileMode.CreateNew, FileAccess.Write,
                       FileShare.None, 4096, FileOptions.Asynchronous))
            {
                created = true;
                string hash = await ReceiveAsync(client ?? Client, prefix + file, stream, SetupLimit, progress, token)
                    .ConfigureAwait(false);
                if (hash != expected) throw new CryptographicException();
            }
            token.ThrowIfCancellationRequested();
            File.Move(partial, destination);
            created = false;
            progress.Report(100);
            return expected;
        }
        finally { if (created) File.Delete(partial); }
    }

    private static string Checksum(byte[] bytes, string file)
    {
        using var lines = new StringReader(new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF'));
        string? match = null;
        while (lines.ReadLine() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            if (line.Length < 67 || line[64] != ' ' || line[65] is not (' ' or '*') ||
                !line[..64].All(Uri.IsHexDigit)) throw new InvalidDataException();
            if (line[66..] != file) continue;
            if (match != null) throw new InvalidDataException();
            match = line[..64].ToUpperInvariant();
        }
        return match ?? throw new InvalidDataException();
    }

    private static bool Transient(Exception ex) => ex switch
    {
        HttpRequestException request => request.StatusCode is null or HttpStatusCode.RequestTimeout ||
                                        (int)request.StatusCode >= 500,
        OperationCanceledException => true,
        _ => false
    };

    private static async Task<string> ReceiveAsync(HttpClient client, string url, Stream output,
        int limit, IProgress<int>? progress, CancellationToken token)
    {
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(token);
        budget.CancelAfter(TimeSpan.FromSeconds(progress == null ? 40 : 600));
        for (int attempt = 0; ; attempt++)
        {
            try
            {
                using var idle = CancellationTokenSource.CreateLinkedTokenSource(budget.Token);
                idle.CancelAfter(TimeSpan.FromSeconds(15));
                return await TransferAsync(client, url, output, limit, progress, idle).ConfigureAwait(false);
            }
            catch (Exception ex) when (attempt == 0 && !budget.IsCancellationRequested && Transient(ex))
            {
                // Restart from the canonical URL, never reuse a stale signed CDN link.
                output.SetLength(0);
                output.Position = 0;
                progress?.Report(0);
                await Task.Delay(500, token).ConfigureAwait(false);
            }
        }
    }

    private static async Task<string> TransferAsync(HttpClient client, string url, Stream output, int limit,
        IProgress<int>? progress, CancellationTokenSource idle, bool probe = false, bool head = false)
    {
        var uri = new Uri(url);
        var token = idle.Token;
        for (int redirects = 0; ; redirects++)
        {
            using var request = new HttpRequestMessage(head ? HttpMethod.Head : HttpMethod.Get, uri);
            request.Headers.UserAgent.ParseAdd("BJUT-YanXiaoBei/" + Program.Version);
            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token)
                .ConfigureAwait(false);
            if ((int)response.StatusCode is 301 or 302 or 303 or 307 or 308)
            {
                if (redirects >= 2 || response.Headers.Location is not { IsAbsoluteUri: true } next ||
                    next.Scheme != Uri.UriSchemeHttps || !next.IsDefaultPort || next.UserInfo != "" ||
                    next.Fragment != "" || next.Host is not ("release-assets.githubusercontent.com" or "objects.githubusercontent.com"))
                    throw new InvalidDataException();
                uri = next;
                continue;
            }
            response.EnsureSuccessStatusCode();
            var headers = response.Content.Headers;
            long? size = headers.ContentLength;
            if (response.StatusCode != HttpStatusCode.OK || headers.ContentRange != null ||
                headers.ContentEncoding.Count != 0 || size <= 0 || size > limit) throw new InvalidDataException();
            if (head) return "";

            using var input = await response.Content.ReadAsStreamAsync(token).ConfigureAwait(false);
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            byte[] buffer = new byte[64 * 1024];
            long total = 0;
            int last = 0;
            while (true)
            {
                if (!probe) idle.CancelAfter(TimeSpan.FromSeconds(30));
                int read;
                try { read = await input.ReadAsync(buffer.AsMemory(), token).ConfigureAwait(false); }
                catch (IOException e) { throw new HttpRequestException("Transfer interrupted", e); }
                if (read == 0) break;
                total += read;
                if (total > limit || total > size) throw new InvalidDataException();
                hash.AppendData(buffer, 0, read);
                await output.WriteAsync(buffer.AsMemory(0, read), token).ConfigureAwait(false);
                if (progress != null && size is long length)
                {
                    int percent = (int)(99 * total / length);
                    if (percent > last) progress.Report(last = percent);
                }
            }
            if (total == 0 || total < size) throw new HttpRequestException("Incomplete transfer");
            return Convert.ToHexString(hash.GetHashAndReset());
        }
    }

    internal static string ErrorMessage(Exception error) => error switch
    {
        HttpRequestException { StatusCode: HttpStatusCode.NotFound } =>
            UiText.Format("此版本缺少 Windows {0} 安装包或校验文件，请稍后重试或查看发布页。", UpdateDownload.Arch),
        HttpRequestException { StatusCode: HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests } =>
            UiText.Get("GitHub 暂时限制了下载，请稍后重试。"),
        OperationCanceledException or TimeoutException => UiText.Get("下载超时，请检查网络和系统代理后重试。"),
        CryptographicException => UiText.Get("安装包的 SHA256 校验失败，已停止更新。请重新下载。"),
        InvalidDataException or DecoderFallbackException => UiText.Get("更新地址、安装包或校验文件无效，已停止更新。请核对发布页。"),
        IOException or UnauthorizedAccessException => UiText.Get("无法保存更新文件，请检查临时目录权限和磁盘空间后重试。"),
        _ => UiText.Get("无法从 GitHub 下载更新，请检查网络和系统代理后重试。")
    };
}
