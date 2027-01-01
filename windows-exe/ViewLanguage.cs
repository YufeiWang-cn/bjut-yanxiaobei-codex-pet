using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;

namespace YanXiaoBei;

// Shared XAML stays in Chinese for compatibility with the PowerShell renderer.
// Capture literal labels once, before the first snapshot. Never scan live task titles.
internal sealed class ViewLanguage
{
    private readonly List<Action> labels = [];

    public ViewLanguage(Window window)
    {
        string title = window.Title;
        labels.Add(() => window.Title = UiText.Get(title));
        Capture(window);
    }

    private void Capture(FrameworkElement element)
    {
        if (element.ToolTip is string hint) labels.Add(() => element.ToolTip = UiText.Get(hint));
        if (element is TextBlock block)
        {
            // Changing Text would detach named counter runs from the shared XAML.
            if (block.Inlines.Count > 1 && block.Inlines.FirstInline is Run prefix)
            {
                string key = prefix.Text;
                labels.Add(() =>
                {
                    prefix.Text = UiText.Get(key);
                    if (UiText.English) block.FontSize = 10;
                    else block.ClearValue(TextBlock.FontSizeProperty);
                });
            }
            else if (block.Text.Length > 0)
            {
                string key = block.Text;
                labels.Add(() => block.Text = UiText.Get(key));
            }
            return;
        }
        if (element is Button button && button.Content is string caption)
            labels.Add(() => button.Content = UiText.Get(caption));
        foreach (var child in LogicalTreeHelper.GetChildren(element).OfType<FrameworkElement>()) Capture(child);
    }

    internal MenuItem Command(string key)
    {
        var item = new MenuItem { Header = UiText.Get(key) };
        if (key.Length > 0) labels.Add(() => item.Header = UiText.Get(key));
        return item;
    }

    internal void Apply()
    {
        foreach (var update in labels) update();
    }
}

internal sealed partial class PetWindow
{
    private readonly ViewLanguage language;

    private void AddLanguage(MenuItem group)
    {
        var zh = new MenuItem { Header = "简体中文", IsCheckable = true };
        var en = new MenuItem { Header = "English", IsCheckable = true };
        group.Items.Add(zh);
        group.Items.Add(en);
        void Select(bool english)
        {
            zh.IsChecked = !english;
            en.IsChecked = english;
            if (UiText.English == english) return;
            UiText.English = english;
            language.Apply();
            LayoutPanels(false);
            RenderPanelLanguage();
            SavePanels();
            Diagnostics.RefreshLanguage(window);
        }
        zh.Click += (_, _) => Select(false);
        en.Click += (_, _) => Select(true);
        Select(UiText.English);
    }

    // Repaint the cached display model, without firing notifications or touching the bridge.
    private void RenderPanelLanguage()
    {
        RefreshQuotaDisplay();
        if (panelErrorScope != null) ShowPanelError(panelErrorScope, panelErrorText, panelErrorTip);
        if (activityOffline)
        {
            Control<TextBlock>("StateLabel").Text = UiText.Get(" · 状态暂不可用");
            Control<TextBlock>("PetCaption").Text = UiText.Get("状态离线");
            Control<TextBlock>("TaskTrayEmpty").Text = UiText.Get("状态暂不可用，恢复连接后更新");
            Control<TextBlock>("TaskTrayCount").Text = UiText.Get("-- 项");
            UpdateTaskSummary(null);
            return;
        }
        if (shownPetLabel != null)
        {
            Control<TextBlock>("StateLabel").Text = " · " + UiText.Get(shownPetLabel);
            Control<TextBlock>("PetCaption").Text = UiText.Get(shownPetLabel);
        }
        if (shownCounts != null) UpdateTaskSummary(shownCounts);
        Control<TextBlock>("TaskTrayCount").Text = TaskCountText(taskRows.Count);
        Control<TextBlock>("TaskTrayCount").ToolTip = threadHint == null ? null : UiText.Get(threadHint);
        Control<TextBlock>("TaskTrayEmpty").Text = UiText.Get(threadHint ?? "暂时没有活动任务");
        MaskTitles(hideTaskTitles);
    }
}
