using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace YanXiaoBei;

// Compiled only in the throw-away project made by Test-ExeHandoff.ps1.
internal sealed class UpdateFixture : HttpMessageHandler
{
    internal static readonly string Root = Environment.GetEnvironmentVariable("YXB_FIXTURE")!;
    internal static readonly HttpClient Client = new(new UpdateFixture());
    private static readonly string Target = Environment.GetEnvironmentVariable("YXB_TARGET")!;
    private static readonly string Prefix = Updates.Releases + "/download/v" + Target + "/";

    // Test-ExeHandoff substitutes the nonce in the throw-away project and all
    // of its mutex names. Neither process uses the user's Startup folder.
    private const string Nonce = "__FOLLOW_ID__";
    private const string Watcher = @"Local\YanXiaoBeiCodexWatcher-" + Nonce;
    private static string Data => Path.Combine(Root, "switch-data");
    private static string Startup => Path.Combine(Root, "switch-startup");
    private static string Flag => Path.Combine(Data, "autostart-enabled.flag");
    private static string Local(string name) => Path.Combine(Data, name);

    internal static bool IsFollowSandbox(string data, string? startup) =>
        Guid.TryParseExact(Nonce, "N", out _) && Path.IsPathFullyQualified(Root) &&
        Path.GetFileName(Root) == "upgrade-" + Nonce &&
        Directory.GetParent(Root)?.Name == ".test-output" &&
        Setup.InstallIdentity.Same(Path.GetDirectoryName(Environment.ProcessPath!), Path.Combine(Root, "便携 桌宠 (1)")) &&
        Setup.InstallIdentity.Same(Environment.GetEnvironmentVariable("YANXIAOBEI_DATA_DIR") ?? "", Data) &&
        data == Data && startup == Startup;

    internal static bool RejectWatcher()
    {
        if (!File.Exists(Local("reject"))) return false;
        File.WriteAllText(Local("rejected"), Environment.ProcessId.ToString());
        return true;
    }

    internal static bool ObserveWatcher()
    {
        File.WriteAllText(Local("received"), Environment.ProcessId.ToString());
        var clock = System.Diagnostics.Stopwatch.StartNew();
        while (File.Exists(Flag) && clock.ElapsedMilliseconds < 20000) Thread.Sleep(50);
        File.WriteAllText(Local("stopped"), Environment.ProcessId.ToString());
        return true; // never enter desktop discovery, even on a failed assertion
    }

    internal static int Follow(bool watcher)
    {
        if (!IsFollowSandbox(Data, Startup)) return 3;
        Setup.InstallIdentity.SafeFolder(Data);
        Setup.InstallIdentity.SafeFolder(Startup);
        using var desktop = new Desktop(Data, Startup);
        if (watcher)
        {
            if (Environment.GetEnvironmentVariable("YANXIAOBEI_FOLLOW_HANDOFF") != "1") return 4;
            desktop.Watch();
            return 0;
        }
        bool WatcherActive()
        {
            if (!Mutex.TryOpenExisting(Watcher, out var mutex)) return false;
            mutex.Dispose();
            return true;
        }
        try
        {
            Directory.CreateDirectory(Data);
            Directory.CreateDirectory(Startup);
            string shortcut = Path.Combine(Startup, "BJUT-YanXiaoBei-Codex.lnk");
            string other = Local("YanXiaoBei.exe");
            File.WriteAllText(other, "inert");
            File.WriteAllText(Flag, "prior");
            Setup.ShellLinks.Write(shortcut, other, "--watch", "Start BJUT YanXiaoBei when Codex Desktop opens", true);
            var before = File.ReadAllBytes(shortcut);
            desktop.InitializeFollow();
            if (WatcherActive() || desktop.OtherFollowTarget() != other)
                throw new IOException("Startup unexpectedly took over follow");
            File.WriteAllText(Local("reject"), "");
            try
            {
                desktop.SwitchFollowAsync(other, default).GetAwaiter().GetResult();
                throw new InvalidOperationException("Accepted a watcher that did not send READY");
            }
            catch (IOException) when (File.Exists(Local("rejected"))) { }
            if (File.Exists(Local("received")) || !before.SequenceEqual(File.ReadAllBytes(shortcut)) ||
                File.ReadAllText(Flag) != "prior" || !SpinWait.SpinUntil(() => !WatcherActive(), 5000))
                throw new IOException("Rejected watcher broke the original follow settings");

            File.Delete(Local("reject"));
            desktop.SwitchFollowAsync(other, default).GetAwaiter().GetResult();
            if (!SpinWait.SpinUntil(() => File.Exists(Local("received")), 8000))
                throw new IOException("Watcher did not receive FOLLOW");
            var link = Setup.ShellLinks.Read(shortcut);
            if (!WatcherActive() || link.Target != Environment.ProcessPath || link.Arguments != "--watch" ||
                desktop.OtherFollowTarget() != null || !desktop.IsFollowing)
                throw new IOException("Wrong follow owner");
            desktop.SetFollow(false);
            if (!SpinWait.SpinUntil(() => !WatcherActive(), 8000) ||
                File.ReadAllText(Local("stopped")) != File.ReadAllText(Local("received")) ||
                File.Exists(shortcut) || File.Exists(Flag) ||
                Directory.EnumerateFiles(Data, ".yanxiaobei-*").Any() || Directory.EnumerateFiles(Startup, ".yanxiaobei-*").Any())
                throw new IOException("Test watcher did not shut down cleanly");
            File.WriteAllText(Path.Combine(Root, "follow-passed"), Program.Version);
            return 0;
        }
        catch (Exception ex) { File.WriteAllText(Path.Combine(Root, "follow-failed"), ex.ToString()); return 1; }
        finally { File.Delete(Flag); }
    }

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        string url = request.RequestUri!.AbsoluteUri;
        if (url == Updates.Api || url == Updates.Latest)
        {
            var files = new[] { "SHA256SUMS.txt", $"YanXiaoBei-{Target}-win-x64-Setup.exe" };
            var feed = new[]
            {
                new {
                    draft = false, prerelease = !ReleaseVersion.Parse(Target)!.Value.Stable,
                    tag_name = "v" + Target, html_url = Updates.Releases + "/tag/v" + Target, body = "模拟更新",
                    assets = files.Select(name => new { name, state = "uploaded", browser_download_url = Prefix + name })
                }
            };
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                { Content = new StringContent(url == Updates.Latest
                    ? JsonSerializer.Serialize(feed[0]) : JsonSerializer.Serialize(feed)) });
        }
        string asset = url.StartsWith(Prefix, StringComparison.Ordinal) ? url[Prefix.Length..] : "";
        if (asset != "SHA256SUMS.txt" && asset != $"YanXiaoBei-{Target}-win-x64-Setup.exe")
            throw new InvalidDataException("Unexpected URL");
        return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StreamContent(File.OpenRead(Path.Combine(Root, "assets", asset)))
        });
    }

    internal static int Go()
    {
        var host = new Window { ShowInTaskbar = false, Opacity = 0, ShowActivated = false };
        bool closed = false, clicked = false, progress = false;
        host.Closed += (_, _) => closed = true;
        using var updates = new Updates(host, Path.Combine(Root, "prefs"), _ => { });
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(70) };
        timer.Tick += (_, _) =>
        {
            foreach (var dialog in host.OwnedWindows.Cast<Window>().ToArray())
            {
                if (dialog is UpdatePrompt) progress = true;
                else if (!clicked && dialog.Content is Grid grid)
                {
                    var buttons = (WrapPanel)grid.Children[2];
                    var update = buttons.Children.Cast<Button>().Single(b => (string)b.Tag == "update");
                    clicked = true;
                    update.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
                }
            }
        };
        try
        {
            host.Show();
            timer.Start();
            var release = Updates.FetchAsync(CancellationToken.None, Client).GetAwaiter().GetResult();
            if (release?.Version != Target || !ReleaseVersion.Parse(Program.Version)!.Value.CanUpgradeTo(release.Number))
                throw new InvalidOperationException("The update was not discovered");
            updates.Offer(release);
            if (!clicked || !progress || !closed) throw new InvalidOperationException("WPF update not handed off");
            File.WriteAllText(Path.Combine(Root, "transferred"), Program.Version);
            return 0;
        }
        catch (Exception ex) { File.WriteAllText(Path.Combine(Root, "failed"), ex.ToString()); return 1; }
        finally { timer.Stop(); if (!closed) host.Close(); }
    }
}

internal sealed partial class PetWindow
{
    internal void FixtureStart()
    {
        window.ShowActivated = false;
        window.Opacity = 0;
        window.IsHitTestVisible = false;
        var close = new DispatcherTimer { Interval = TimeSpan.FromSeconds(4) };
        close.Tick += (_, _) => { close.Stop(); window.Close(); };
        window.ContentRendered += (_, _) =>
        {
            File.WriteAllText(Path.Combine(UpdateFixture.Root, "rendered"), Program.Version);
            close.Start();
        };
        window.Closed += (_, _) => File.WriteAllText(Path.Combine(UpdateFixture.Root, "closed"), Program.Version);
    }
}
