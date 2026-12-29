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
