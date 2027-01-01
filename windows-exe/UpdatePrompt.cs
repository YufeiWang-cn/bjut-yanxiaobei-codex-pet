using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace YanXiaoBei;

internal sealed class UpdatePrompt : Window
{
    private readonly CancellationTokenSource stop = new();
    private readonly TextBlock message = new() { TextWrapping = TextWrapping.Wrap };
    private readonly ProgressBar bar = new() { Height = 10, Margin = new Thickness(0, 15, 0, 15), IsIndeterminate = true };
    private readonly Button cancel = new() { Content = UiText.Get("取消下载"), MinWidth = 100, Padding = new Thickness(8, 5, 8, 5),
        HorizontalAlignment = HorizontalAlignment.Right, IsCancel = true };
    private bool finished, accepted, closeOwner;
    private string? failure;

    private UpdatePrompt(string version)
    {
        Title = UiText.Get("燕小北更新至 ") + version;
        Width = Math.Min(460, SystemParameters.WorkArea.Width);
        SizeToContent = SizeToContent.Height;
        ResizeMode = ResizeMode.NoResize;
        FontFamily = new FontFamily("Microsoft YaHei UI");
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Content = new StackPanel { Margin = new Thickness(20), Children = { message, bar, cancel } };
        Advance(0);
        cancel.Click += (_, _) => Cancel();
        Closing += (_, e) => { if (!finished) { e.Cancel = true; Cancel(); } };
    }

    private void Advance(int value)
    {
        if (finished || stop.IsCancellationRequested) return;
        bar.IsIndeterminate = value == 0 || value == 100;
        bar.Value = value;
        message.Text = value switch
        {
            0 => UiText.Get("正在获取更新文件…"),
            100 => UiText.Get("下载完成，正在校验并准备更新…"),
            _ => UiText.Format("正在下载更新包  {0}%", value)
        } + UiText.Get("\n更新时桌宠将自动重启，请保持 Codex 运行。");
        if (value == 100) cancel.Content = UiText.Get("取消更新");
    }

    private void Cancel()
    {
        if (finished || stop.IsCancellationRequested) return;
        cancel.IsEnabled = false;
        message.Text = UiText.Get("正在取消更新…");
        stop.Cancel();
    }

    private void OwnerClosing(object? sender, CancelEventArgs args)
    {
        if (finished) return;
        closeOwner = args.Cancel = true;
        Cancel();
    }

    private async Task Download(string version)
    {
        var meter = new Progress<int>(Advance);
        try
        {
            await Task.Run(() => UpdateTransfer.StartAsync(version, meter, stop.Token));
            accepted = true;
        }
        catch (Exception) when (stop.IsCancellationRequested) { }
        catch (Exception ex)
        {
            failure = ex switch
            {
                UpdateTransfer.Refused or Win32Exception => UiText.Get("无法准备更新。\n") + ex.Message,
                _ => UpdateDownload.ErrorMessage(ex)
            };
        }
        finally { finished = true; Close(); }
    }

    internal static void Run(Window owner, Updates.Release release, Action<string> status, Action manual)
    {
        var prompt = new UpdatePrompt(release.Version) { Owner = owner };
        owner.Closing += prompt.OwnerClosing;
        prompt.Loaded += Begin;
        async void Begin(object sender, RoutedEventArgs args)
        {
            prompt.Loaded -= Begin;
            await prompt.Download(release.Version);
        }
        try { prompt.ShowDialog(); }
        finally { owner.Closing -= prompt.OwnerClosing; prompt.stop.Dispose(); }
        if (prompt.accepted || prompt.closeOwner) { owner.Close(); return; }
        if (prompt.failure == null) { status(UiText.Get("已取消更新")); return; }
        status(UiText.Get("更新未完成"));
        if (MessageBox.Show(owner, prompt.failure + UiText.Get("\n\n当前版本仍可使用。是否打开 GitHub 发布页手动更新？"),
            UiText.Get("燕小北更新未完成"), MessageBoxButton.YesNo, MessageBoxImage.Warning) == MessageBoxResult.Yes) manual();
    }

    internal static void Test()
    {
        var prompt = new UpdatePrompt("1.0.0");
        try
        {
            prompt.Advance(53);
            SelfTest.Require(prompt.bar.Value == 53 && !prompt.bar.IsIndeterminate, "update progress");
            if (UiText.English) SelfTest.Require(prompt.message.Text.StartsWith("Downloading update  53%", StringComparison.Ordinal) &&
                Equals(prompt.cancel.Content, "Cancel download"), "English download progress");
            prompt.cancel.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            SelfTest.Require(prompt.stop.IsCancellationRequested && !prompt.cancel.IsEnabled, "update cancellation");
        }
        finally { prompt.finished = true; prompt.Close(); prompt.stop.Dispose(); }
    }
}
