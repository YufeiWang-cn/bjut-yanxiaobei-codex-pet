using System.IO;
using System.Net;
using System.Net.Http;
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
            updates.Offer(new Updates.Release(Updates.Number.Parse(Target)!.Value, Target, "模拟更新"));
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
