using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Documents;

namespace YanXiaoBei;

internal sealed partial class PetWindow
{
    // Called only by the isolated smoke test. Use real XAML controls without
    // opening a conversation, resetting quota, or querying a live account.
    private void TestPanel()
    {
        static void Expect(bool condition, string detail)
        {
            if (!condition) throw new InvalidOperationException("Panel regression: " + detail);
        }
        void Feed(object payload, bool allowActivity = true)
        {
            using var json = JsonDocument.Parse(JsonSerializer.SerializeToUtf8Bytes(payload));
            ApplyBridgeState(json.RootElement, allowActivity);
        }

        string Value(string name) => Control<TextBlock>(name).Text;
        string Count(string name) => ((Run)window.FindName(name)).Text;
        var panel = Control<StackPanel>("TaskListPanel");
        var summary = Control<Grid>("TaskSummary");
        var trayCount = Control<TextBlock>("TaskTrayCount");
        var status = Control<TextBlock>("StatusText");
        var fiveBar = Control<Border>("FiveHourBar");
        var weekBar = Control<Border>("WeeklyBar");
        var fiveReset = Control<TextBlock>("FiveHourReset");
        var credits = Control<TextBlock>("ResetCreditValue");
        var proNote = Control<Border>("ProWeeklyNote");
        var meter = Control<Grid>("FiveHourMeter");
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var tasks = new[]
        {
            new { id = "044d2adf-195c-4572-9fd9-c41dbc790a0d", title = "示例任务", state = "waiting", label = "需要确认" },
            new { id = "5af945a8-68ff-4479-a809-93cc459d8b15", title = "示例二", state = "active", label = "执行中" }
        };
        var pet = new
        {
            type = "pet-state", fetchedAt = now, petState = "waiting", label = "需要确认",
            counts = new { active = 2, waiting = 1, ready = 0, failed = 0 }, tasks
        };
        var plus = new
        {
            type = "snapshot", windowLayout = "5h-7d", planType = "plus", fetchedAt = now,
            primary = new { usedPercent = 0, resetsAt = now + 3600 },
            secondary = new { usedPercent = 100, resetsAt = now + 172800 },
            resetCredits = new { availableCount = 1, expiresAt = now + 1800 }
        };
        Feed(new { pet, quota = new { primary = new { usedPercent = 25 } } }, false);
        Expect(panel.Children.Count == 0 && lastQuota == null, "startup activity or unclassified quota");
        using (var truncated = JsonDocument.Parse("""{"title":"测试\uD83D"}"""))
            Expect(PanelString(truncated.RootElement, "title") == "测试", "incomplete UTF-16 title");
        Feed(new { pet, quota = plus });
        Expect(Count("TaskRunningValue") == "1" && Count("TaskTotalValue") == "2" &&
            Value("PetCaption") == "需要确认", "missing count fallback");
        Expect(panel.Children.Count == 2 && Value("TaskTrayCount") == "2 项", "task row count");
        var row = (Button)panel.Children[0];
        var firstGrid = (Grid)row.Content;
        Expect((string)row.Tag == tasks[0].id && ((TextBlock)firstGrid.Children[1]).Text == "Codex · 示例任务" &&
            AutomationProperties.GetName(row) == "Codex，示例任务，需要确认", "task target/title/accessibility");
        Expect(Value("FiveHourValue") == "100% 剩余" && Value("WeeklyValue") == "0% 剩余" &&
            fiveBar.Width > 0 && weekBar.Width == 0 && fiveReset.ToolTip != null &&
            credits.Text == "重置 ×1" && credits.ToolTip is string expiry && expiry.Contains("到期"), "full and empty quota");
        Expect(status.Text.StartsWith("PLUS 额度", StringComparison.Ordinal), "plan fallback");
        void Language(bool english)
        {
            var language = window.ContextMenu.Items.OfType<MenuItem>().Single(m => Equals(m.Header, "语言 / Language"));
            var choice = (MenuItem)language.Items[english ? 1 : 0];
            choice.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            Expect(choice.IsChecked && UiText.English == english && Preferences.IsEnglish(dataRoot) == english,
                "language selection was not saved");
        }
        var state = (activityHeartbeat, shownCounts, shownPetState, lastQuota, window.Left, window.Top, notifyCompletion);
        Language(true);
        var englishRow = (Button)panel.Children[0];
        Expect(AutomationProperties.GetName(englishRow) == "Codex, 示例任务, Waiting" &&
            Value("PetCaption") == "Waiting" && Value("TaskTrayCount") == "2 tasks" &&
            Value("FiveHourValue") == "100% left" && credits.Text == "Reset ×1" &&
            Control<TextBlock>("TaskTotalCell").Text == "All 2", "English quota, title or state");
        Expect(window.ContextMenu.Items.OfType<MenuItem>().Any(item => Equals(item.Header, "Run diagnostics")) &&
            Equals(Control<Button>("RefreshButton").ToolTip, "Refresh now"), "English actions");
        Expect(state == (activityHeartbeat, shownCounts, shownPetState, lastQuota, window.Left, window.Top, notifyCompletion),
            "language switch changed runtime state");
        MaskTitles(true);
        Expect(!AutomationProperties.GetName((Button)panel.Children[0]).Contains(tasks[0].title) &&
            AutomationProperties.GetName((Button)panel.Children[0]).Contains("Task 1"), "English private row");
        Language(false);
        Expect(hideTaskTitles && Value("PetCaption") == "需要确认" && Count("TaskTotalValue") == "2",
            "switch back lost masking or counts");
        MaskTitles(false);
        row = (Button)panel.Children[0];
        for (int i = 0; i < 10; i++) Feed(pet);
        Expect(ReferenceEquals(panel.Children[0], row), "heartbeat rebuilt an unchanged row");
        UpdateCountdowns(DateTimeOffset.FromUnixTimeSeconds(now + 23));
        Expect(status.Text.Contains("23 秒前更新"), "quota age did not advance");
        UpdateCountdowns(DateTimeOffset.FromUnixTimeSeconds(now + 185));
        Expect(status.Text.Contains("已过期"), "expired quota");
        UpdateCountdowns(DateTimeOffset.FromUnixTimeSeconds(now + 3599));
        Expect(status.Text.Contains("已过期 · 59 分钟前"), "expiry before hour boundary");
        UpdateCountdowns(DateTimeOffset.FromUnixTimeSeconds(now + 3600));
        Expect(status.Text == $"已过期 · PLUS · {DateTimeOffset.FromUnixTimeSeconds(now).ToLocalTime():MM-dd HH:mm}",
            "expiry marker lost at the hour boundary");
        MaskTitles(true);
        var masked = (Button)panel.Children[0];
        Expect(((TextBlock)((Grid)masked.Content).Children[1]).Text == "Codex · 任务 1" &&
            !AutomationProperties.GetName(masked).Contains(tasks[0].title) &&
            !masked.ToolTip.ToString()!.Contains(tasks[0].title) && Equals(masked.Tag, tasks[0].id), "private task row");
        MaskTitles(false);
        row = (Button)panel.Children[0];
        Expect(AutomationProperties.GetName(row).Contains(tasks[0].title), "restore visible task title");
        int notifications = 0;
        onCompletion = (done, failed) => notifications += done + failed;
        var second = panel.Children[1];
        tasks[0] = new { id = tasks[0].id, title = "示例任务", state = "ready", label = "已完成" };
        Feed(pet);
        Expect(!ReferenceEquals(panel.Children[0], row) && ReferenceEquals(panel.Children[1], second),
            "row diff replaced the wrong tasks");
        Feed(pet);
        Expect(notifications == 1, "one completion per transition");
        onCompletion = null;
        Expect(IsFreshAt(100, 115) && IsFreshAt(100, 95) && !IsFreshAt(100, 116) &&
            !IsFreshAt(100, 94), "activity age boundary");
        CheckActivityFreshness(true);
        Expect(panel.Children.Count == 0 && Count("TaskRunningValue") == "--" &&
            Value("PetCaption") == "状态离线" && status.ToolTip != null, "bridge exit");
        Refresh();
        Expect(status.Text.Contains("数据桥离线"), "manual refresh obscured offline status");
        Feed(pet);
        Expect(panel.Children.Count == 2 && status.ToolTip == null, "bridge recovery");
        Feed(new { type = "pet-state", fetchedAt = now - 60, petState = "running", tasks });
        Expect(panel.Children.Count == 0 && Value("TaskTrayCount") == "-- 项", "stale snapshot");
        Feed(new { type = "pet-state", fetchedAt = now, petState = "idle", counts = new { total = 0 } });
        Expect(Value("TaskTrayCount") == "0 项" && Count("TaskRunningValue") == "0" &&
            Value("TaskTrayEmpty") == "暂时没有活动任务", "offline to empty");
        UpdateTaskSummary(new Counts(250, 104, 99, 45, 2));
        Expect(Count("TaskRunningValue") == "99+" && Count("TaskWaitingValue") == "99" &&
            AutomationProperties.GetName(summary).Contains("任务 250") &&
            summary.ToolTip is string details && details.Contains("出错 2"), "summary and exact counts");
        Feed(pet);
        Feed(new { type = "pet-state", fetchedAt = now, petState = "idle", tasks = Array.Empty<object>() });
        Expect(panel.Children.Count == 0 && Count("TaskTotalValue") == "0" &&
            Control<TextBlock>("TaskTrayEmpty").Visibility == Visibility.Visible, "deleted activity");

        var pro = new
        {
            type = "snapshot", windowLayout = "5h-7d", planType = "prolite", planLabel = "Pro 100",
            proWeeklyOnly = true, fetchedAtMs = now * 1000, secondary = new { usedPercent = 77, resetsAt = now + 173100 }
        };
        Feed(pro);
        UpdateCountdowns();
        RefreshQuotaDisplay();
        Expect(status.Text.StartsWith("Pro 100 额度", StringComparison.Ordinal) &&
            meter.Visibility == Visibility.Hidden && proNote.Visibility == Visibility.Visible, "weekly-only Pro");
        Expect(Value("FiveHourValue") == "--% 剩余" && fiveBar.Width == 0 &&
            fiveReset.Text == "时间未知" && fiveReset.ToolTip == null && credits.Text == "重置 --" &&
            credits.ToolTip is string missing && !missing.Contains("到期"), "old plan state not cleared");
        Expect(Value("WeeklyValue") == "23% 剩余" && weekBar.Width > 0 &&
            Value("WeeklyReset").Contains('天'), "weekly quota");
        Feed(new { type = "snapshot", windowLayout = "5h-7d", planType = "pro", planLabel = "Pro 200",
            primary = new { usedPercent = 62, resetsAt = now - 10 } });
        Expect(meter.Visibility == Visibility.Visible && proNote.Visibility == Visibility.Collapsed &&
            Value("FiveHourValue") == "38% 剩余" && fiveReset.Text == "即将重置" &&
            Value("WeeklyValue") == "--% 剩余" && weekBar.Width == 0, "return to regular window");
        Feed(new { type = "snapshot", windowLayout = "5h-7d", planType = "promax", planLabel = "Pro 500",
            primary = new { usedPercent = (int?)null }, fetchedAt = now - 7200 });
        Expect(Value("FiveHourValue") == "--% 剩余" && meter.Visibility == Visibility.Visible &&
            proNote.Visibility == Visibility.Collapsed &&
            status.Text == $"已过期 · Pro 500 · {DateTimeOffset.FromUnixTimeSeconds(now - 7200).ToLocalTime():MM-dd HH:mm}",
            "unknown quota and older local update time");
        var slowThreads = new { type = "error", scope = "threads", message = "Codex 会话列表超时，正在重试" };
        var delayed = new { type = "pet-state", fetchedAt = now, threadsError = true, tasks };
        Feed(pro);
        Feed(new { pet = delayed, quota = pro, error = slowThreads });
        Expect(status.Text.StartsWith("Pro 100 额度", StringComparison.Ordinal) && status.ToolTip == null &&
            trayCount.Text == "2 项" && trayCount.ToolTip is string hint && hint.Contains("会话列表") &&
            !hint.Contains("网络") && !hint.Contains("代理") && panel.Children.Count == 2, "thread timeout obscured quota or tasks");
        var reconnect = new { type = "error", scope = "bridge", code = "THREAD_LIST_TIMEOUT", retryable = true, message = "network PRIVATE" };
        Feed(new { pet = delayed, quota = pro, error = reconnect });
        Expect(status.ToolTip == null && status.Text.StartsWith("Pro 100", StringComparison.Ordinal) &&
            trayCount.ToolTip is string reconnectHint && reconnectHint == "会话列表更新较慢，正在重试" &&
            Value("WeeklyValue") == "23% 剩余", "coded thread reconnect affected quota");
        Feed(new { type = "error", scope = "threads", code = "THREAD_LIST_FAILED", message = "timeout PRIVATE" });
        Expect(trayCount.ToolTip is string failureHint && failureHint.Contains("任务读取失败"), "thread failure parsed from message");
        Feed(reconnect);
        Feed(new { type = "pet-state", fetchedAt = now, threadsError = true });
        UpdateCountdowns(DateTimeOffset.FromUnixTimeSeconds(now + 23));
        Expect(Value("TaskTrayEmpty").Contains("会话列表") && status.Text.Contains("23 秒前更新"),
            "task retry did not retain the quota clock");
        Feed(new { type = "error", scope = "quota", message = "401 do-not-display" });
        Expect(status.Text.Contains("重新登录") && status.ToolTip is string safe && !safe.Contains("do-not-display"), "redaction");
        Language(true);
        Expect(status.Text == "Sign in to Codex and refresh." && !status.Text.Contains("do-not-display"),
            "language switch lost redacted error");
        Language(false);
        Feed(slowThreads);
        Feed(new { pet = delayed, quota = pro, error = slowThreads });
        Feed(new { type = "error", scope = "bridge", message = "Codex 会话列表持续超时，正在自动重连" });
        Expect(status.Text.Contains("重新登录") && trayCount.ToolTip != null, "thread error displaced unresolved quota failure");
        Feed(reconnect);
        Expect(status.Text.Contains("重新登录") && trayCount.ToolTip != null, "coded reconnect cleared unresolved quota failure");
        Feed(new { pet, quota = pro });
        Feed(pet);
        Expect(status.Text.Contains("重新登录") && trayCount.ToolTip == null &&
            Value("TaskTrayEmpty") == "暂时没有活动任务", "activity recovery masked a quota error");
        Feed(new { type = "snapshot" });
        Expect(status.Text.Contains("重新登录"), "invalid snapshot cleared quota failure");
        Feed(pro);
        Expect(status.ToolTip == null && status.Text.StartsWith("Pro 100", StringComparison.Ordinal), "error recovery");
        Feed(new { type = "error", scope = "threads", message = "query failed do-not-display" });
        Feed(new { type = "pet-state", fetchedAt = now, threadsError = true });
        Expect(Value("TaskTrayEmpty").Contains("任务读取失败") && trayCount.ToolTip is string taskError &&
            !taskError.Contains("do-not-display") && status.ToolTip == null, "thread error persists during heartbeat");
        Feed(new { type = "error", scope = "quota", message = "Codex 额度查询超时，正在重试" });
        Expect(status.Text == "额度查询超时，请稍后刷新" && trayCount.ToolTip != null, "quota timeout mistaken for network failure");
        Feed(new { type = "error", scope = "quota", code = "QUOTA_TIMEOUT", message = "connection timeout PRIVATE" });
        Expect(status.Text == "额度查询超时，请稍后刷新", "coded quota timeout parsed from message");
        Feed(new { pet = delayed, quota = plus });
        Expect(status.Text.StartsWith("PLUS", StringComparison.Ordinal) && status.ToolTip == null &&
            trayCount.ToolTip != null, "new quota did not recover independently");
        Feed(pet);
        Expect(trayCount.ToolTip == null && Value("TaskTrayEmpty") == "暂时没有活动任务" &&
            status.ToolTip == null && !status.Text.Contains("任务读取失败"), "thread recovery");
        foreach (var message in new[] { "connection timeout", "ECONNRESET", "ENOTFOUND", "network unavailable", "代理未连接" })
        {
            Feed(new { type = "error", scope = "quota", message });
            Expect(status.Text == "请检查网络或代理后刷新", "missing network guidance");
        }
        Feed(new { type = "error", scope = "bridge", code = "BRIDGE_DISCONNECTED", message = "read ECONNRESET PRIVATE" });
        Expect(status.Text == "数据服务中断，正在自动重连…", "local pipe failure mistaken for a network failure");
        Feed(new { type = "error", scope = "bridge", code = "BRIDGE_INIT_TIMEOUT", message = "会话列表持续超时 network PRIVATE" });
        Expect(status.Text == "数据服务中断，正在自动重连…" && trayCount.ToolTip == null, "legacy words overrode bridge error code");
        Feed(new { type = "error", scope = "bridge", message = "Codex 数据服务初始化超时，正在自动重连" });
        Expect(status.Text.Contains("自动重连") && !status.Text.Contains("网络"), "bridge timeout mistaken for network failure");
        Feed(new { type = "pet-state", fetchedAt = now, bridgeConnected = true });
        Expect(status.Text.Contains("网络"), "bridge reconnect cleared unresolved quota error");
        Feed(pro);
        Expect(status.ToolTip == null, "stale quota tooltip after reconnect");
        Feed(new { pet, error = new { scope = "activity", message = "EPERM" } });
        Expect(panel.Children.Count == 0 && status.Text.Contains("读取受限"), "activity read failure");
        Feed(new { pet, quota = pro });
        Expect(panel.Children.Count == 2 && status.ToolTip == null, "combined state recovery");
    }
}
