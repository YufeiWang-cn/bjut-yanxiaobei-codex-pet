using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Shapes;

namespace YanXiaoBei;

internal sealed partial class PetWindow
{
    // Only keep fields displayed by the panel. In particular, do not retain
    // JsonDocuments, diagnostic messages, unrelated session data or credit titles.
    private readonly record struct Counts(int Total, int Running, int Waiting, int Ready, int Failed);
    private readonly record struct TaskRow(string Id, string Title, string State, string Label, string Kind);
    private readonly record struct Meter(double? Remaining, DateTimeOffset? ResetAt);
    private readonly record struct QuotaView(
        string Plan, bool WeeklyOnly, Meter FiveHours, Meter Week,
        int? Credits, DateTimeOffset? Expires, DateTimeOffset? Fetched);

    private readonly List<TaskRow> taskRows = [];
    private Counts? shownCounts;
    private string? shownPetState;
    private string? shownPetLabel;
    private long? activityHeartbeat;
    private bool activityOffline;
    private QuotaView? lastQuota;
    private string? panelErrorScope;
    private string panelErrorText = "", panelErrorTip = "";
    private string? quotaErrorHint;
    private string? threadHint;
    private bool hideTaskTitles;
    private long transientUntil = 0;
    private Action<int, int>? onCompletion = null;

    private static JsonElement PanelField(JsonElement obj, string name) =>
        obj.ValueKind == JsonValueKind.Object && obj.TryGetProperty(name, out var value) ? value : default;

    private static string PanelString(JsonElement obj, string name, string fallback = "")
    {
        var field = PanelField(obj, name);
        if (field.ValueKind != JsonValueKind.String) return fallback;
        try { return field.GetString() is { Length: > 0 } text ? text : fallback; }
        // A JS UTF-16 title limit can leave an escaped unpaired surrogate.
        // Keep the readable prefix without discarding the other tasks or restarting Node.
        catch (InvalidOperationException)
        {
            string raw = field.GetRawText();
            if (raw.Length >= 8 && raw[^7] == '\\' && raw[^6] == 'u')
            {
                try { return JsonSerializer.Deserialize<string>(raw[..^7] + "\"") ?? fallback; }
                catch (JsonException) { }
            }
            return fallback;
        }
    }

    private static long? PanelNumber(JsonElement obj, string name)
    {
        var field = PanelField(obj, name);
        return field.ValueKind == JsonValueKind.Number && field.TryGetInt64(out long value) ? value : null;
    }

    private static int? PanelCount(JsonElement obj, string name) =>
        PanelNumber(obj, name) is long n ? (int)Math.Clamp(n, 0, int.MaxValue) : null;

    // Handles both a single stdout message and a complete bridge-state.json snapshot.
    // On startup an old cache can supply quota, never live activity or stale errors.
    private void ApplyBridgeState(JsonElement state, bool allowActivity = true)
    {
        var type = PanelString(state, "type");
        var quota = type == "snapshot" ? state : PanelField(state, "quota");
        var previousQuota = lastQuota;
        bool validQuota = PanelString(quota, "windowLayout") == "5h-7d";
        if (validQuota)
            ApplyQuota(quota);
        if (!allowActivity) return;

        // A combined snapshot may still contain the last good quota while a retry is pending.
        if (validQuota && (type == "snapshot" || previousQuota != lastQuota)) quotaErrorHint = null;
        var pet = type == "pet-state" ? state : PanelField(state, "pet");
        var error = type == "error" ? state : PanelField(state, "error");
        var scope = PanelString(error, "scope");
        var message = PanelString(error, "message");
        var code = PanelString(error, "code");
        // A repeated timeout reconnects the bridge. Only legacy payloads need a text fallback.
        bool threadIssue = scope == "threads" || code is "THREAD_LIST_TIMEOUT" or "THREAD_LIST_FAILED" ||
            (code.Length == 0 && scope == "bridge" && message.Contains("会话列表持续超时"));
        if (type is "" or "pet-state")
        {
            activityHeartbeat = PanelNumber(pet, "fetchedAt");
            if (scope != "activity" && IsActivityFresh())
            {
                ApplyActivity(pet);
                if (!threadIssue)
                    SetThreadHint(PanelField(pet, "threadsError").ValueKind == JsonValueKind.True
                        ? threadHint ?? "会话列表更新较慢，正在重试" : null);
            }
            else SetActivityOffline();
        }

        if (threadIssue) SetThreadHint(BridgeErrorHint("threads", message, code));
        if (!threadIssue && error.ValueKind == JsonValueKind.Object)
        {
            if (scope == "activity") SetActivityOffline();
            var hint = BridgeErrorHint(scope, message, code);
            if (scope == "quota") quotaErrorHint = hint;
            ShowPanelError(scope, hint, hint);
        }
        else if (panelErrorScope is string previous && ErrorResolved(previous, type, pet))
        {
            if (quotaErrorHint != null)
            {
                ShowPanelError("quota", quotaErrorHint, quotaErrorHint);
                return;
            }
            panelErrorScope = null;
            var status = Control<TextBlock>("StatusText");
            status.ToolTip = null;
            if (lastQuota is QuotaView q) ShowQuotaStatus(q);
            else status.Text = UiText.Get("数据桥已恢复，等待额度更新…");
        }
    }

    // Each source must recover independently, even when errors overlap.
    private bool ErrorResolved(string scope, string type, JsonElement pet)
    {
        if (scope == "quota") return quotaErrorHint == null;
        if (type == "error") return false;
        if (type == "" || scope == "offline") return true;
        if (type != "pet-state") return false;
        return scope switch
        {
            "activity" => true,
            "bridge" => PanelField(pet, "bridgeConnected").ValueKind == JsonValueKind.True,
            _ => false
        };
    }

    private bool IsActivityFresh() =>
        activityHeartbeat is long timestamp && IsFreshAt(timestamp, DateTimeOffset.UtcNow.ToUnixTimeSeconds());

    private static bool IsFreshAt(long timestamp, long now) => timestamp >= now - 15 && timestamp <= now + 5;

    private void CheckActivityFreshness(bool bridgeExited)
    {
        if (bridgeExited || !IsActivityFresh()) SetActivityOffline();
        if (bridgeExited && panelErrorScope != "offline")
            ShowPanelError("offline", "数据桥离线，正在自动重连…", "若持续离线，请右键桌宠选择“运行诊断”，检查 Node.js 和 Codex。");
    }

    private void ShowPanelError(string scope, string text, string tooltip)
    {
        panelErrorScope = scope;
        var status = Control<TextBlock>("StatusText");
        panelErrorText = text;
        panelErrorTip = tooltip;
        status.Text = UiText.Get(text);
        status.ToolTip = UiText.Get(tooltip);
    }

    // The bridge error may contain paths or account data. Never forward its raw text to a tooltip.
    private static string BridgeErrorHint(string scope, string message, string code)
    {
        bool Matches(string pattern) => Regex.IsMatch(message, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        const string timeout = "timeout|timed? ?out|超时";
        if (scope == "threads")
            return code == "THREAD_LIST_TIMEOUT" || (code.Length == 0 && Matches(timeout))
                ? "会话列表更新较慢，正在重试" : "任务读取失败，请右键运行诊断";
        if (scope == "bridge" && code is "BRIDGE_INIT_TIMEOUT" or "QUOTA_TIMEOUT")
            return "数据服务中断，正在自动重连…";
        if (code == "QUOTA_TIMEOUT") return "额度查询超时，请稍后刷新";
        if (Matches(@"\b(401|unauthorized|unauthenticated)\b|登录|sign in")) return "请在 Codex 重新登录后刷新额度";
        if (Matches(@"\b(429|rate limit)\b|频繁")) return "请求过于频繁，请稍后刷新";
        if (Matches("ENOENT|not found|找不到")) return "未找到 Codex，请右键运行诊断";
        if (Matches("EACCES|EPERM|permission|拒绝访问")) return "读取受限，请右键运行诊断";
        if (scope == "activity") return "任务读取失败，请右键运行诊断";
        if (scope == "bridge" && code is "BRIDGE_DISCONNECTED" or "BRIDGE_START_FAILED") return "数据服务中断，正在自动重连…";
        if (Matches("ECONN|ENOTFOUND|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|network|proxy|connection timed? ?out|网络|代理"))
            return "请检查网络或代理后刷新";
        if (scope == "bridge") return "数据服务中断，正在自动重连…";
        return Matches(timeout) ? "额度查询超时，请稍后刷新" : "额度暂不可用，请刷新或运行诊断";
    }

    private void SetThreadHint(string? hint)
    {
        if (threadHint == hint) return;
        threadHint = hint;
        Control<TextBlock>("TaskTrayCount").ToolTip = hint == null ? null : UiText.Get(hint);
        if (!activityOffline) Control<TextBlock>("TaskTrayEmpty").Text = UiText.Get(hint ?? "暂时没有活动任务");
    }

    private static readonly Dictionary<uint, SolidColorBrush> panelBrushes = [];
    private static SolidColorBrush PanelBrush(uint argb)
    {
        if (panelBrushes.TryGetValue(argb, out var brush)) return brush;
        brush = new SolidColorBrush(Color.FromArgb((byte)(argb >> 24), (byte)(argb >> 16), (byte)(argb >> 8), (byte)argb));
        brush.Freeze();
        panelBrushes.Add(argb, brush);
        return brush;
    }

    private void SetActivityOffline()
    {
        activityHeartbeat = null;
        if (activityOffline) return;
        activityOffline = true;
        SetThreadHint(null);
        shownCounts = null;
        shownPetState = shownPetLabel = null;
        SetPetState("idle");
        var label = Control<TextBlock>("StateLabel");
        label.Text = UiText.Get(" · 状态暂不可用");
        label.Foreground = PanelBrush(0xffcbd5e1);
        Control<TextBlock>("PetCaption").Text = UiText.Get("状态离线");
        Control<Ellipse>("StateDot").Fill = PanelBrush(0xff94a3b8);
        taskRows.Clear();
        Control<StackPanel>("TaskListPanel").Children.Clear();
        var empty = Control<TextBlock>("TaskTrayEmpty");
        empty.Text = UiText.Get("状态暂不可用，恢复连接后更新");
        empty.Visibility = Visibility.Visible;
        Control<TextBlock>("TaskTrayCount").Text = UiText.Get("-- 项");
        UpdateTaskSummary(null);
    }

    private void ApplyActivity(JsonElement pet)
    {
        bool recovering = activityOffline;
        activityOffline = false;
        string state = PanelString(pet, "petState", "idle");
        string label = PanelString(pet, "label", "空闲中");
        if (state != shownPetState || label != shownPetLabel)
        {
            if (state != shownPetState) SetPetState(state);
            shownPetState = state;
            shownPetLabel = label;
            (uint dot, uint text) = state switch
            {
                "running" => (0xff62d6f1, 0xff8fe7f6),
                "waiting" => (0xffffd166, 0xffffda80),
                "failed" => (0xffff6b6b, 0xffff9292),
                "review" => (0xff9b8cff, 0xffb9aeff),
                _ => (0xff72ddb4, 0xffa1e8cc)
            };
            Control<Ellipse>("StateDot").Fill = PanelBrush(dot);
            var stateLabel = Control<TextBlock>("StateLabel");
            stateLabel.Foreground = PanelBrush(text);
            stateLabel.Text = " · " + UiText.Get(label);
            Control<TextBlock>("PetCaption").Text = UiText.Get(label);
        }

        var counts = PanelField(pet, "counts");
        int waiting = PanelCount(counts, "waiting") ?? 0;
        int running = PanelCount(counts, "running") ?? Math.Max(0, (PanelCount(counts, "active") ?? 0) - waiting);
        int ready = PanelCount(counts, "ready") ?? 0;
        int failed = PanelCount(counts, "failed") ?? 0;
        int total = PanelCount(counts, "total") ?? (int)Math.Min(int.MaxValue, (long)running + waiting + ready + failed);
        var summary = new Counts(total, running, waiting, ready, failed);
        if (summary != shownCounts) UpdateTaskSummary(summary);
        UpdateTaskRows(PanelField(pet, "tasks"), recovering);
    }

    private void UpdateTaskSummary(Counts? counts)
    {
        shownCounts = counts;
        static string Format(int? count) => count switch
        {
            null => "--", > 99 => "99+", _ => count.Value.ToString(CultureInfo.InvariantCulture)
        };
        // These four inline Runs are FrameworkContentElements, not controls.
        ((Run)window.FindName("TaskTotalValue")).Text = Format(counts?.Total);
        ((Run)window.FindName("TaskRunningValue")).Text = Format(counts?.Running);
        ((Run)window.FindName("TaskWaitingValue")).Text = Format(counts?.Waiting);
        ((Run)window.FindName("TaskReadyValue")).Text = Format(counts?.Ready);
        var summary = Control<Grid>("TaskSummary");
        string? text = counts is Counts c
            ? UiText.Format("任务 {0} · 进行 {1} · 待确认 {2} · 完成 {3} · 出错 {4}", c.Total, c.Running, c.Waiting, c.Ready, c.Failed) : null;
        summary.ToolTip = text ?? UiText.Get("状态暂不可用；不代表任务已停止");
        AutomationProperties.SetName(summary, text ?? UiText.Get("状态暂不可用"));
    }

    private void UpdateTaskRows(JsonElement tasks, bool recovering)
    {
        // Ignore heartbeat timestamps; unchanged rows keep keyboard focus and layout.
        var rows = Control<StackPanel>("TaskListPanel").Children;
        int oldSize = taskRows.Count;
        int ready = 0, failed = 0;
        var running = !recovering && onCompletion != null && oldSize > 0
            ? taskRows.Where(t => t.State is "active" or "waiting").Select(t => t.Id).ToHashSet(StringComparer.Ordinal)
            : null;
        int index = 0;
        if (tasks.ValueKind == JsonValueKind.Array)
        {
            foreach (var task in tasks.EnumerateArray())
            {
                if (task.ValueKind != JsonValueKind.Object) continue;
                var row = new TaskRow(PanelString(task, "id"), PanelString(task, "title"),
                    PanelString(task, "state"), PanelString(task, "label"), PanelString(task, "kindLabel", "Codex"));
                if (row.Id.Length > 0 && row.State is "ready" or "failed" && running?.Remove(row.Id) == true)
                {
                    if (row.State == "ready") ready++;
                    else failed++;
                }
                if (index >= taskRows.Count)
                {
                    rows.Add(CreateTaskButton(row, index));
                    taskRows.Add(row);
                }
                else if (taskRows[index] != row)
                {
                    var replacement = CreateTaskButton(row, index);
                    rows.RemoveAt(index);
                    rows.Insert(index, replacement);
                    taskRows[index] = row;
                }
                index++;
            }
        }
        if (index < oldSize)
        {
            rows.RemoveRange(index, oldSize - index);
            taskRows.RemoveRange(index, oldSize - index);
        }
        if (ready + failed > 0) onCompletion?.Invoke(ready, failed);
        if (!recovering && index == oldSize) return;
        Control<TextBlock>("TaskTrayCount").Text = TaskCountText(index);
        var empty = Control<TextBlock>("TaskTrayEmpty");
        empty.Text = UiText.Get(threadHint ?? "暂时没有活动任务");
        empty.Visibility = index == 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    private static string TaskCountText(int count) => UiText.English
        ? count == 1 ? "1 task" : $"{count} tasks" : $"{count} 项";

    private static readonly FontFamily taskFont = new("Microsoft YaHei UI");

    private void MaskTitles(bool enabled)
    {
        hideTaskTitles = enabled;
        var rows = Control<StackPanel>("TaskListPanel").Children;
        rows.Clear();
        for (int i = 0; i < taskRows.Count; i++) rows.Add(CreateTaskButton(taskRows[i], i));
    }

    private Button CreateTaskButton(TaskRow task, int index)
    {
        if (hideTaskTitles) task = task with { Title = UiText.Format("任务 {0}", index + 1) };
        if (UiText.English)
        {
            string suffix = task.Id[Math.Max(0, task.Id.Length - 6)..];
            if (!hideTaskTitles && (task.Title == "任务 " + suffix || task.Title == "Codex 任务 " + suffix))
                task = task with { Title = "Task " + suffix };
            task = task with { Label = UiText.Get(task.Label) };
        }
        (uint dot, uint text) = task.State switch
        {
            "waiting" => (0xffffd166, 0xffffda80),
            "failed" => (0xffff6b6b, 0xffff9292),
            "ready" => (0xff9b8cff, 0xffc4bcff),
            _ => (0xff62d6f1, 0xffa8edf5)
        };
        var grid = new Grid();
        grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(14) });
        grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(62) });
        grid.Children.Add(new Ellipse
        {
            Width = 7, Height = 7, Fill = PanelBrush(dot),
            HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Center
        });
        var title = new TextBlock
        {
            Text = task.Kind + " · " + task.Title, FontFamily = taskFont, FontSize = 10,
            Foreground = PanelBrush(0xfff0f3f8), VerticalAlignment = VerticalAlignment.Center,
            TextTrimming = TextTrimming.CharacterEllipsis, Margin = new Thickness(0, 0, 5, 0)
        };
        Grid.SetColumn(title, 1);
        grid.Children.Add(title);
        var badge = new Border
        {
            Width = 60, Height = 22, CornerRadius = new CornerRadius(7),
            HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center,
            Background = PanelBrush((dot & 0x00ffffff) | 0x30000000),
            Child = new TextBlock
            {
                Text = task.Label, FontFamily = taskFont, FontSize = 10, FontWeight = FontWeights.SemiBold,
                Foreground = PanelBrush(text), TextAlignment = TextAlignment.Center,
                HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center
            }
        };
        Grid.SetColumn(badge, 2);
        grid.Children.Add(badge);
        var button = new Button
        {
            Style = (Style)window.FindResource("TaskButton"), Tag = task.Id, Content = grid,
            Margin = new Thickness(0, 0, 0, 4), ToolTip = title.Text + UiText.Get("\n点击在 Codex 中打开此任务")
        };
        AutomationProperties.SetName(button, string.Join(UiText.Get("，"), task.Kind, task.Title, task.Label));
        button.Click += OpenTask;
        return button;
    }

    private void OpenTask(object sender, RoutedEventArgs args)
    {
        if (sender is Button { Tag: string { Length: > 0 } id }) OpenCodex(id);
        args.Handled = true;
    }

    private static DateTimeOffset? PanelTime(JsonElement obj, string name, bool milliseconds = false)
    {
        if (PanelNumber(obj, name) is not long value || value <= 0) return null;
        if (milliseconds)
            return value <= 253402300799999L ? DateTimeOffset.FromUnixTimeMilliseconds(value) : null;
        return value <= 253402300799L ? DateTimeOffset.FromUnixTimeSeconds(value) : null;
    }

    private static Meter ReadMeter(JsonElement obj)
    {
        var used = PanelField(obj, "usedPercent");
        double? remaining = used.ValueKind == JsonValueKind.Number &&
            used.TryGetDouble(out double n) && double.IsFinite(n) ? Math.Clamp(100d - n, 0d, 100d) : null;
        return new Meter(remaining, PanelTime(obj, "resetsAt"));
    }

    private void ApplyQuota(JsonElement quota)
    {
        var primary = PanelField(quota, "primary");
        var secondary = PanelField(quota, "secondary");
        var credits = PanelField(quota, "resetCredits");
        string plan = PanelString(quota, "planLabel");
        if (string.IsNullOrWhiteSpace(plan))
        {
            plan = PanelString(quota, "planType").Trim().ToUpperInvariant();
            if (plan.Length == 0) plan = "CODEX";
        }

        // The bridge normalizes the slots and establishes weekly-only mode on a complete read.
        // Partial responses and old caches must not turn a missing window into "unlimited".
        var week = ReadMeter(secondary);
        var q = new QuotaView(plan,
            PanelField(quota, "proWeeklyOnly").ValueKind == JsonValueKind.True &&
            primary.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined && week.Remaining.HasValue,
            ReadMeter(primary), week,
            credits.ValueKind == JsonValueKind.Object ? PanelCount(credits, "availableCount") ?? 0 : null,
            PanelTime(credits, "expiresAt"),
            PanelTime(quota, "fetchedAtMs", true) ?? PanelTime(quota, "fetchedAt"));
        if (q == lastQuota) return;
        lastQuota = q;
        RefreshQuotaDisplay();
    }

    private void RefreshQuotaDisplay()
    {
        if (lastQuota is not QuotaView q) return;
        // Keep the 5H track measured while displaying the Pro badge.
        Control<Grid>("FiveHourMeter").Visibility = q.WeeklyOnly ? Visibility.Hidden : Visibility.Visible;
        Control<Border>("ProWeeklyNote").Visibility = q.WeeklyOnly ? Visibility.Visible : Visibility.Collapsed;
        SetMeter("FiveHourValue", "FiveHourBar", q.FiveHours);
        SetMeter("WeeklyValue", "WeeklyBar", q.Week);
        var reset = Control<TextBlock>("ResetCreditValue");
        reset.Text = q.Credits is int count ? UiText.Format("重置 ×{0}", count) : UiText.Get("重置 --");
        reset.ToolTip = q.Credits is null ? UiText.Get("当前账号接口未提供可重置次数")
            : q.Expires is DateTimeOffset expiry ? UiText.Format("最近一张 {0:yyyy-MM-dd HH:mm} 到期", expiry.ToLocalTime())
            : UiText.Get("可用重置次数（只读显示，不会执行重置）");
        RefreshMeterTime("FiveHourReset", q.FiveHours, UiText.Get("5 小时额度"));
        RefreshMeterTime("WeeklyReset", q.Week, UiText.Get("每周额度"));
        if (panelErrorScope == null) ShowQuotaStatus(q);
    }

    private void SetMeter(string valueName, string barName, Meter meter)
    {
        var value = Control<TextBlock>(valueName);
        var bar = Control<Border>(barName);
        if (meter.Remaining is not double remaining)
        {
            value.Text = UiText.Get("--% 剩余");
            bar.Width = 0;
            return;
        }
        value.Text = UiText.Format("{0:0}% 剩余", remaining);
        double available = ((Border)bar.Parent).ActualWidth;
        bar.Width = (available > 0 ? available : 165) * remaining / 100;
        bar.Background = PanelBrush(remaining switch
        {
            <= 20 => 0xffff6b6b,
            <= 45 => 0xffffd166,
            _ => 0xff66d9a7
        });
    }

    private void ShowQuotaStatus(QuotaView quota, DateTimeOffset? now = null)
    {
        var status = Control<TextBlock>("StatusText");
        string when = UiText.Get("更新时间未知");
        if (quota.Fetched is DateTimeOffset timestamp)
        {
            long age = (long)((now ?? DateTimeOffset.UtcNow) - timestamp).TotalSeconds;
            if (age >= 3600)
            {
                var local = timestamp.ToLocalTime().ToString("MM-dd HH:mm", CultureInfo.InvariantCulture);
                status.Text = UiText.Format("已过期 · {0} · {1}", quota.Plan, local);
                return;
            }
            when = age switch
            {
                < -5 => UiText.Get("请核对系统时间"),
                < 10 => UiText.Get("刚刚更新"),
                < 60 => UiText.Format("{0} 秒前更新", age),
                <= 150 => UiText.Format("{0} 分钟前更新", age / 60),
                _ => UiText.Format("已过期 · {0} 分钟前", age / 60)
            };
        }
        status.Text = UiText.Format("{0} 额度 · {1}", quota.Plan, when);
    }

    private static string FormatCountdown(DateTimeOffset? reset)
    {
        if (reset is null) return UiText.Get("时间未知");
        var span = reset.Value - DateTimeOffset.UtcNow;
        if (span <= TimeSpan.Zero) return UiText.Get("即将重置");
        return span.Days > 0 ? UiText.Format("{0}天{1}小时", span.Days, span.Hours) : UiText.Format("{0}小时{1}分", span.Hours, span.Minutes);
    }

    private void RefreshMeterTime(string name, Meter meter, string label)
    {
        var control = Control<TextBlock>(name);
        control.Text = FormatCountdown(meter.ResetAt);
        control.ToolTip = meter.ResetAt is DateTimeOffset time ? UiText.Format("{0}于 {1:yyyy-MM-dd HH:mm} 重置", label, time.ToLocalTime()) : null;
    }

    private void UpdateCountdowns(DateTimeOffset? now = null)
    {
        if (lastQuota is not QuotaView q) return;
        Control<TextBlock>("FiveHourReset").Text = FormatCountdown(q.FiveHours.ResetAt);
        Control<TextBlock>("WeeklyReset").Text = FormatCountdown(q.Week.ResetAt);
        if (panelErrorScope == null && Environment.TickCount64 >= transientUntil) ShowQuotaStatus(q, now);
    }
}
