using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;

namespace YanXiaoBei;

internal static class DownloadTests
{
    private sealed class Handler(Func<string, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            return Task.FromResult(respond(request.RequestUri!.AbsoluteUri));
        }
    }

    private sealed class Meter(Action<int> report) : IProgress<int>
    {
        public void Report(int value) => report(value);
    }

    internal static void Run(string root)
    {
        // Only use a local transport. Even a rejected URL must never reach the network.
        const string version = "9.1.0";
        const string name = "YanXiaoBei-" + version + "-win-x64-Setup.exe";
        const string prefix = Updates.Releases + "/download/v" + version + "/";
        const string manifest = prefix + "SHA256SUMS.txt";
        const string setup = prefix + name;
        const string cdn = "https://release-assets.githubusercontent.com/download?example=1";
        var folder = Directory.CreateDirectory(Path.Combine(root, "下载测试 (1)")).FullName;
        var target = Path.Combine(folder, name);
        byte[] body = new byte[150_000];
        body[0] = 77;
        body[1] = 90;
        string digest = Convert.ToHexString(SHA256.HashData(body));
        string entry = digest.ToLowerInvariant() + "  " + name;
        string sums = "\uFEFF" + digest + "  portable.zip\r\n" + entry + "\r\n";
        var reports = new List<int>();
        var paths = new List<string>();
        static void Check(bool success, string detail) => SelfTest.Require(success, "Update download: " + detail);
        static HttpResponseMessage Text(string value) => new(HttpStatusCode.OK) { Content = new StringContent(value) };
        static HttpResponseMessage FileBody(byte[] value, long? length = null)
        {
            var result = new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(value) };
            result.Content.Headers.ContentLength = length == -1 ? null : length ?? value.Length;
            return result;
        }
        static HttpResponseMessage Redirect(string link) =>
            new(HttpStatusCode.Redirect) { Headers = { Location = new Uri(link, UriKind.RelativeOrAbsolute) } };

        string Fetch(Func<string, HttpResponseMessage> respond, CancellationTokenSource? cancel = null,
            string tag = version, string? file = null)
        {
            reports.Clear();
            paths.Clear();
            using var client = new HttpClient(new Handler(url => { paths.Add(url); return respond(url); }));
            var meter = new Meter(percent =>
            {
                reports.Add(percent);
                if (percent > 0) cancel?.Cancel();
            });
            return UpdateDownload.FetchAsync(tag, file ?? target, meter, cancel?.Token ?? default, client)
                .GetAwaiter().GetResult();
        }
        void Reject<T>(Action request) where T : Exception
        {
            try { request(); }
            catch (T error)
            {
                Check(!string.IsNullOrEmpty(UpdateDownload.ErrorMessage(error)), "missing failure message");
                Check(!Directory.EnumerateFileSystemEntries(folder).Any() && !reports.Contains(100), "failed transfer left files");
                return;
            }
            throw new InvalidOperationException("Download unexpectedly accepted " + typeof(T).Name);
        }

        string verified = Fetch(url => url switch
        {
            manifest => Text(sums),
            setup => Redirect(cdn),
            cdn => FileBody(body),
            _ => throw new InvalidOperationException("Wrong asset URL")
        });
        Check(paths.SequenceEqual([manifest, setup, cdn]) && verified == digest &&
            File.ReadAllBytes(target).SequenceEqual(body), "asset selection or checksum");
        Check(reports.First() == 0 && reports.Last() == 100 && reports.Count > 2 &&
            reports.SequenceEqual(reports.Distinct().Order()), "progress");
        try
        {
            Fetch(_ => throw new InvalidOperationException("Overwriting an existing download"));
            throw new InvalidOperationException("Accepted an existing destination");
        }
        catch (IOException) { Check(File.ReadAllBytes(target).SequenceEqual(body), "existing file changed"); }
        File.Delete(target);
        Fetch(url => url == manifest ? Text(entry.Replace("  ", " *")) : FileBody(body, -1));
        Check(reports.SequenceEqual([0, 100]) && File.ReadAllBytes(target).SequenceEqual(body), "unknown length");
        File.Delete(target);

        var rejected = new List<string> { Program.Version, "0.3.0", "0.2.12", "../9.1.0", "0.3.0-beta.3", "0.3.0-rc.00" };
        const string futureBeta = "9.0.0-beta.2";
        if (Program.Version.Contains("-beta.", StringComparison.Ordinal))
        {
            string betaSetup = UpdateDownload.SetupName(futureBeta);
            string betaTarget = Path.Combine(folder, betaSetup);
            string betaPrefix = Updates.Releases + "/download/v" + futureBeta + "/";
            Fetch(url => url == betaPrefix + "SHA256SUMS.txt" ? Text(digest + "  " + betaSetup) : FileBody(body),
                tag: futureBeta, file: betaTarget);
            Check(paths.SequenceEqual([betaPrefix + "SHA256SUMS.txt", betaPrefix + betaSetup]) &&
                File.ReadAllBytes(betaTarget).SequenceEqual(body), "beta upgrade");
            File.Delete(betaTarget);
        }
        else rejected.Add(futureBeta);
        foreach (var tag in rejected)
        {
            Reject<InvalidDataException>(() => Fetch(_ => Text(sums), tag: tag,
                file: Path.Combine(folder, $"YanXiaoBei-{tag}-win-x64-Setup.exe")));
            Check(paths.Count == 0, "invalid version triggered a network request");
        }
        Reject<InvalidDataException>(() => Fetch(_ => Text(sums), file: Path.Combine(folder, "Other.exe")));
        foreach (string value in new[] { "invalid", entry + ".zip", entry + "\n" + entry, entry[1..],
                     entry.Replace("  ", "  dir/"), new string('a', 65_537) })
        {
            Reject<InvalidDataException>(() => Fetch(_ => Text(value)));
            Check(paths.SequenceEqual([manifest]), "invalid manifest triggered payload download");
        }

        foreach (string link in new[] { "/other", "http://release-assets.githubusercontent.com/app",
                     cdn.Replace(".com/", ".com.example.invalid/"), cdn.Replace(".com/", ".com:5000/"),
                     cdn.Replace("https://", "https://user@"), "https://github.com/other/project" })
        {
            Reject<InvalidDataException>(() => Fetch(_ => Redirect(link)));
            Check(paths.Count == 1, "followed invalid redirect");
        }
        Reject<InvalidDataException>(() => Fetch(_ => Redirect(cdn)));
        Check(paths.Count == 3, "redirect loop");
        Reject<InvalidDataException>(() => Fetch(url => url == manifest ? Text(sums) : FileBody(body, 300_000_000)));
        Reject<InvalidDataException>(() => Fetch(url => url == manifest ? Text(sums) : FileBody(body, 800)));
        Reject<InvalidDataException>(() => Fetch(url => url == manifest ? Text(sums) : new(HttpStatusCode.PartialContent)));
        Reject<CryptographicException>(() => Fetch(url => url == manifest ? Text(sums) : FileBody([1, 2, 3])));
        Check(paths.Count == 2, "retried a checksum failure");
        Reject<HttpRequestException>(() => Fetch(_ => new(HttpStatusCode.NotFound)));
        Check(paths.Count == 1, "retried a permanent HTTP error");
        Reject<HttpRequestException>(() => Fetch(_ => new(HttpStatusCode.TooManyRequests)));
        Check(paths.Count == 1, "retried a rate limit");
        Reject<OperationCanceledException>(() => Fetch(_ => throw new TaskCanceledException("Timeout")));
        Check(paths.Count == 2, "timeout must retry only once");
        using var cancel = new CancellationTokenSource();
        Reject<OperationCanceledException>(() => Fetch(url => url == manifest ? Text(sums) : FileBody(body), cancel));
        Reject<OperationCanceledException>(() => Fetch(_ => Text(sums), cancel));
        Check(paths.Count == 0, "started a cancelled request");

        int tries = 0;
        Fetch(url => url == manifest ? Text(sums) : ++tries == 1 ? FileBody([2, 3], 8) : FileBody(body));
        Check(paths.SequenceEqual([manifest, setup, setup]) && File.ReadAllBytes(target).SequenceEqual(body),
            "retry did not discard partial content");
        File.Delete(target);
        try
        {
            Fetch(url =>
            {
                if (url == manifest) return Text(sums);
                File.WriteAllText(target, "other file");
                return FileBody(body);
            });
            throw new InvalidOperationException("Replaced concurrent download");
        }
        catch (IOException)
        {
            Check(File.ReadAllText(target) == "other file" && !reports.Contains(100), "concurrent file removed");
        }
        File.Delete(target);
        Directory.Delete(folder);
        Console.WriteLine("PASS update assets, redirect restrictions, limits, SHA256, cancellation and retry cleanup");
    }
}
