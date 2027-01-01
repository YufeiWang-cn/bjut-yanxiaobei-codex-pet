using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace YanXiaoBei.Setup;

internal sealed class Wizard : Window
{
    private enum Page { Options, Working, Failed, Done }

    private readonly bool uninstall, needsRecovery;
    private readonly string operation, summary, details;
    private readonly Action<bool, bool, bool, Action<string, int>> execute;
    private readonly Grid view;
    private readonly Button primary, secondary, browse;
    private readonly TextBox directory;
    private readonly CheckBox follow, shortcut, clear;
    private Page page;
    internal bool Launch { get; private set; }
    // The setup worker reads this snapshot, never the WPF text box.
    internal string InstallDirectory { get; private set; }
    internal bool ConfirmRecovery { get; private set; }

    internal Wizard(bool uninstall, bool existing, string version, string installDir, string summary,
        bool followDefault, bool desktopDefault, Action<bool, bool, bool, Action<string, int>> execute,
        bool needsRecovery = false)
    {
        this.uninstall = uninstall;
        this.needsRecovery = !uninstall && needsRecovery;
        this.execute = execute;
        operation = uninstall ? "卸载" : existing ? "重新安装" : "安装";
        this.summary = summary;
        FontFamily = new FontFamily("Microsoft YaHei UI");
        FontSize = 14;
        Background = new SolidColorBrush(Color.FromRgb(20, 36, 53));
        Foreground = Brushes.White;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        UseLayoutRounding = true;
        MinWidth = Math.Min(340, SystemParameters.WorkArea.Width);
        MinHeight = Math.Min(275, SystemParameters.WorkArea.Height);
        Width = Math.Min(520, SystemParameters.WorkArea.Width);
        Height = Math.Min(uninstall ? 466 : 498, SystemParameters.WorkArea.Height);

        Content = view = (Grid)XamlReader.Parse(Layout);
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("pet.png"))
        {
            if (stream == null) throw new InvalidDataException(UiText.Get("安装程序缺少燕小北图像。请重新下载。"));
            var pet = new BitmapImage();
            pet.BeginInit();
            pet.CacheOption = BitmapCacheOption.OnLoad;
            pet.StreamSource = stream;
            pet.EndInit();
            pet.Freeze();
            Find<Image>("Pet").Source = pet;
        }
        Find<TextBlock>("VersionLabel").Text = "Windows " + Build.Arch + "   ·   v" + version.Trim().TrimStart('v');
        directory = Find<TextBox>("Directory");
        directory.Text = InstallDirectory = installDir;
        directory.TextChanged += (_, _) =>
        {
            if (!uninstall && page is Page.Options or Page.Failed) InstallDirectory = directory.Text;
        };
        // Wait until editing is complete so typing D:\Apps is never interrupted at D:\.
        directory.LostKeyboardFocus += (_, _) => ApplyDirectory(directory.Text);
        browse = Find<Button>("Browse");
        browse.Visibility = Visible(!uninstall);
        browse.Click += (_, _) => BrowseDirectory();
        details = uninstall
            ? "移除安装版和快捷方式。默认保留个人设置，重新安装时可继续使用。"
            : existing ? "沿用原位置可修复或更新，改选目录可迁移。保留个人设置。"
            : "仅为当前用户安装，沿用已有设置。可从开始菜单打开燕小北。";

        follow = Find<CheckBox>("Follow");
        shortcut = Find<CheckBox>("Shortcut");
        clear = Find<CheckBox>("Clear");
        follow.Visibility = shortcut.Visibility = Visible(!uninstall);
        follow.IsChecked = followDefault;
        shortcut.IsChecked = desktopDefault;
        clear.Visibility = Visible(uninstall);
        clear.IsChecked = false;
        primary = Find<Button>("Primary");
        secondary = Find<Button>("Secondary");
        secondary.Click += (_, _) => Close();
        primary.Click += (_, _) => Proceed();
        Closing += (_, e) => { if (page == Page.Working) e.Cancel = true; };
        Find<Button>("LanguageChoice").Click += (_, _) =>
        {
            if (page is Page.Working or Page.Done) return;
            UiText.English = !UiText.English;
            ApplyLanguage();
            ShowPage(page, UiText.RefreshError(Find<TextBlock>("ErrorText").Text));
        };
        ApplyLanguage();
        ShowPage(Page.Options);
    }

    private void ApplyLanguage()
    {
        Title = UiText.Get("燕小北 · ") + UiText.Get(operation);
        Find<Button>("LanguageChoice").Content = UiText.English ? "简体中文" : "English";
        const string switched = " 保持勾选会将跟随入口切换到安装版。";
        Find<TextBlock>("Summary").Text = summary.EndsWith(switched, StringComparison.Ordinal)
            ? UiText.Get(summary.Substring(0, summary.Length - switched.Length)) + UiText.Get(switched)
            : UiText.Get(summary);
        Find<TextBlock>("Details").Text = UiText.Get(details);
        Find<TextBlock>("LocationLabel").Text = UiText.Get("安装位置");
        System.Windows.Automation.AutomationProperties.SetName(directory, UiText.Get("安装位置"));
        System.Windows.Automation.AutomationProperties.SetName(browse, UiText.Get("浏览安装位置"));
        browse.Content = UiText.Get("浏览");
        ((TextBlock)follow.Content).Text = UiText.Get("由安装版跟随 Codex 启动");
        ((TextBlock)shortcut.Content).Text = UiText.Get("在桌面创建快捷方式");
        ((TextBlock)clear.Content).Text = UiText.Get("同时清除燕小北个人设置（影响旧版）");
    }

    internal void TestLanguage(bool english)
    {
        string path = directory.Text;
        var options = (follow.IsChecked, shortcut.IsChecked, clear.IsChecked);
        Find<Button>("LanguageChoice").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        if (UiText.English != english || !Equals(browse.Content, english ? "Browse" : "浏览") ||
            !Equals(primary.Content, UiText.Get(operation)) || directory.Text != path ||
            (follow.IsChecked, shortcut.IsChecked, clear.IsChecked) != options ||
            english && Regex.IsMatch(Find<TextBlock>("Summary").Text + Find<TextBlock>("Details").Text +
                Find<TextBlock>("Heading").Text + ((TextBlock)clear.Content).Text, @"[\u4e00-\u9fff]"))
            throw new InvalidOperationException("Wizard language or selections changed incorrectly.");
        const string failure = "文件被占用，请关闭相关程序后重试。\n";
        string issue = UiText.Get(failure) + path;
        ShowPage(Page.Failed, issue);
        var button = Find<Button>("LanguageChoice");
        button.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        if (Find<TextBlock>("ErrorText").Text != UiText.Get(failure) + path || !Equals(primary.Content, UiText.Get("重试")))
            throw new InvalidOperationException("Wizard retry prompt or path changed incorrectly.");
        button.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        if (Find<TextBlock>("ErrorText").Text != issue || directory.Text != path ||
            (follow.IsChecked, shortcut.IsChecked, clear.IsChecked) != options)
            throw new InvalidOperationException("Wizard retry lost its original message or choices.");
        ShowPage(Page.Options);
    }

    private T Find<T>(string name) where T : FrameworkElement => (T)view.FindName(name);
    private static Visibility Visible(bool show) => show ? Visibility.Visible : Visibility.Collapsed;

    private void ApplyDirectory(string path)
    {
        if (directory.IsReadOnly) return;
        // Only expand an explicit drive root. Leave invalid and relative paths to the validator.
        if (Regex.IsMatch(path, @"\A[A-Za-z]:[\\/]+\z"))
            path = Path.Combine(path.Substring(0, 2) + "\\", Installation.FolderName);
        if (directory.Text != path) directory.Text = path;
    }

    private void BrowseDirectory()
    {
        if (uninstall || page is Page.Working or Page.Done) return;
        try
        {
            string selected = FolderPicker.Choose(new WindowInteropHelper(this).Handle, InstallDirectory);
            if (string.IsNullOrEmpty(selected)) return;
            ApplyDirectory(selected);
            directory.CaretIndex = directory.Text.Length;
            directory.Focus();
        }
        catch (Exception ex) when (ex is COMException or InvalidCastException or UnauthorizedAccessException or IOException)
        {
            MessageBox.Show(this, UiText.Get("无法打开文件夹选择窗口。请直接输入完整安装路径。"), UiText.Get("燕小北 · 安装位置"),
                MessageBoxButton.OK, MessageBoxImage.Warning);
        }
    }

    private void ShowPage(Page next, string error = "")
    {
        page = next;
        bool busy = next == Page.Working, done = next == Page.Done, failed = next == Page.Failed;
        if (failed) ConfirmRecovery = false;
        Find<Button>("LanguageChoice").IsEnabled = !busy && !done;
        directory.IsReadOnly = uninstall || busy || done;
        browse.IsEnabled = !directory.IsReadOnly;
        Find<FrameworkElement>("Options").Visibility = Visible(!busy && !done);
        Find<FrameworkElement>("Progress").Visibility = Visible(busy);
        Find<FrameworkElement>("Success").Visibility = Visible(done);
        Find<FrameworkElement>("ErrorBox").Visibility = Visible(failed);
        Find<FrameworkElement>("Details").Visibility = Visible(!failed);
        Find<TextBlock>("ErrorText").Text = error;
        Find<TextBlock>("Heading").Text = UiText.Get(done ? operation + "完成" : busy ? "正在" + operation + "…" : operation + "燕小北");
        Find<TextBlock>("Outcome").Text = !uninstall
            ? UiText.Get("请先打开 Codex 并登录。以后也可以从开始菜单启动燕小北。")
            : clear.IsChecked == true ? UiText.Get("已移除安装版并清除个人设置。")
            : UiText.Get("已移除安装版。个人设置已保留。");
        primary.Content = done ? UiText.Get("立即启动") : failed ? UiText.Get("重试") : UiText.Get(operation);
        primary.Visibility = Visible(!busy && !(done && uninstall));
        primary.Background = (Brush)view.Resources[uninstall ? "Remove" : "Accent"];
        primary.IsDefault = !uninstall && !busy && !done;
        secondary.Content = done ? UiText.Get("完成") : UiText.Get("取消");
        secondary.IsDefault = done;
        primary.IsEnabled = secondary.IsEnabled = !busy;
        Find<ScrollViewer>("Body").ScrollToTop();
        if (done || (failed && uninstall)) secondary.Focus();
        else if (failed) primary.Focus();
    }

    private void Proceed()
    {
        if (page == Page.Working) return;
        if (page == Page.Done)
        {
            Launch = !uninstall;
            Close();
            return;
        }
        bool reset = uninstall && clear.IsChecked == true;
        if (reset && MessageBox.Show(this,
            UiText.Get("确定清除本机的燕小北个人设置？\n\n窗口位置、面板开关等设置与旧版共用，清除后无法恢复。已切回旧版的跟随入口将保留。Codex 账号和会话不受影响。"),
            UiText.Get("燕小北 · 确认清除设置"), MessageBoxButton.YesNo, MessageBoxImage.Warning, MessageBoxResult.No) != MessageBoxResult.Yes)
            return;

        bool enable = !uninstall && follow.IsChecked == true, desktop = !uninstall && shortcut.IsChecked == true;
        ApplyDirectory(directory.Text);
        if (needsRecovery)
        {
            ConfirmRecovery = MessageBox.Show(this,
                UiText.Get("如果只是移动了安装目录，请选“否”，退出安装程序后先从新位置启动 YanXiaoBei.exe。\n\n") +
                UiText.Get("确认在以下位置重新安装并更新系统安装记录吗？原文件和个人设置会保留。\n\n") + InstallDirectory,
                UiText.Get("燕小北 · 确认重新安装"), MessageBoxButton.YesNo, MessageBoxImage.Warning, MessageBoxResult.No) == MessageBoxResult.Yes;
            if (!ConfirmRecovery) return;
        }
        ShowPage(Page.Working);
        SetProgress(UiText.Get("正在准备…"), 0);
        // Shell shortcuts require STA. Only immutable options cross the thread boundary.
        var worker = new Thread(() =>
        {
            try
            {
                execute(enable, desktop, reset, (message, percent) =>
                    Dispatcher.BeginInvoke(new Action(() => SetProgress(message, percent))));
                Dispatcher.BeginInvoke(new Action(() => ShowPage(Page.Done)));
            }
            catch (Exception ex) { Dispatcher.BeginInvoke(new Action(() => ShowPage(Page.Failed, ex.Message))); }
        }) { IsBackground = true };
        try
        {
            worker.SetApartmentState(ApartmentState.STA);
            worker.Start();
        }
        catch (Exception ex) { ShowPage(Page.Failed, ex.Message); }
    }

    private void SetProgress(string message, int percent)
    {
        int value = Math.Max(0, Math.Min(100, percent));
        Find<TextBlock>("Status").Text = message;
        Find<TextBlock>("Percent").Text = value + "%";
        Find<ProgressBar>("Bar").Value = value;
    }

    // Exercise the real options, progress, failure and completion layouts without running setup.
    internal void TestLayout()
    {
        if (follow.Visibility != Visible(!uninstall) || shortcut.Visibility != Visible(!uninstall) ||
            clear.Visibility != Visible(uninstall) || clear.IsChecked != false ||
            browse.Visibility != Visible(!uninstall) || directory.IsReadOnly != uninstall ||
            directory.Text != InstallDirectory)
            throw new InvalidOperationException("Unexpected setup options.");
        string original = InstallDirectory;
        string edited = @"D:\我的应用 (1)\" + new string('长', 100) + @"\燕小北";
        if (!uninstall)
        {
            ApplyDirectory(@"C:\");
            if (directory.Text != @"C:\BJUT-YanXiaoBei" || InstallDirectory != directory.Text)
                throw new InvalidOperationException("Picking a drive root must show a dedicated folder.");
            foreach (string value in new[] { directory.Text, edited, "C:", @"C:relative", @"\\host\share\", @"D:\apps\.." })
            {
                ApplyDirectory(value);
                if (directory.Text != value || InstallDirectory != value)
                    throw new InvalidOperationException("Only a drive root may be expanded.");
            }
            directory.Text = edited;
        }
        foreach (var size in new[] { new Size(502, 457), new Size(502, 425), new Size(306, 226) })
        foreach (var state in new[] { Page.Options, Page.Working, Page.Failed, Page.Done })
        {
            ShowPage(state, UiText.Get("请先右键燕小北，选择“关闭桌宠”，然后重试。"));
            SetProgress(UiText.Get("正在校验并复制运行环境…"), 50);
            view.Measure(size);
            view.Arrange(new Rect(size));
            view.UpdateLayout();
            var body = Find<ScrollViewer>("Body");
            if (body.ViewportHeight < 60 || body.ExtentWidth > body.ViewportWidth + 1 ||
                primary.IsEnabled != (state != Page.Working) || secondary.IsEnabled != (state != Page.Working))
                throw new InvalidOperationException("Setup layout or busy state mismatch.");
            bool editable = !uninstall && state is Page.Options or Page.Failed;
            if (directory.IsReadOnly == editable || browse.IsEnabled != editable ||
                InstallDirectory != (uninstall ? original : edited) || directory.Text != InstallDirectory)
                throw new InvalidOperationException("Setup directory changed or has incorrect access.");
            if (editable && (directory.ActualWidth < 90 || browse.ActualWidth < 60 ||
                browse.TranslatePoint(new Point(), directory).X < directory.ActualWidth ||
                browse.TranslatePoint(new Point(), view).X + browse.ActualWidth > size.Width))
                throw new InvalidOperationException("Setup directory controls do not fit.");
            if (state == Page.Working)
            {
                var bar = Find<ProgressBar>("Bar");
                var indicator = (FrameworkElement)bar.Template.FindName("PART_Indicator", bar);
                if (Math.Abs(indicator.ActualWidth * 2 - bar.ActualWidth) > 2 || bar.ActualWidth <= 0)
                    throw new InvalidOperationException("Setup progress bar did not advance.");
            }
            foreach (var button in new[] { primary, secondary })
            {
                if (button.Visibility != Visibility.Visible) continue;
                var origin = button.TranslatePoint(new Point(), view);
                if (origin.X < 0 || origin.Y < 0 || button.ActualWidth < 70 ||
                    origin.X + button.ActualWidth > size.Width + 1 || origin.Y + button.ActualHeight > size.Height + 1)
                    throw new InvalidOperationException("Setup action does not fit.");
            }
        }
        ShowPage(Page.Options);
        if (!uninstall) directory.Text = original;
    }

    private const string Layout = """
<Grid xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
      xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" TextOptions.TextFormattingMode="Display">
  <Grid.Background>
    <LinearGradientBrush StartPoint="0,0" EndPoint="1,1">
      <GradientStop Color="#142435" Offset="0"/>
      <GradientStop Color="#192C40" Offset=".58"/>
      <GradientStop Color="#111C2A" Offset="1"/>
    </LinearGradientBrush>
  </Grid.Background>
  <Grid.Resources>
    <SolidColorBrush x:Key="Accent" Color="#7AE0BD"/>
    <SolidColorBrush x:Key="Remove" Color="#FFA8A8"/>
    <Style TargetType="TextBlock">
      <Setter Property="TextWrapping" Value="Wrap"/>
      <Setter Property="Foreground" Value="#D0DAE6"/>
    </Style>
    <Style TargetType="Button">
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="MinWidth" Value="90"/>
      <Setter Property="Background" Value="#324557"/>
      <Setter Property="Foreground" Value="#F7F9FC"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Padding" Value="16,8"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border Name="Surface" CornerRadius="8" Background="{TemplateBinding Background}"
                    BorderBrush="Transparent" BorderThickness="2" Padding="{TemplateBinding Padding}">
              <ContentPresenter VerticalAlignment="Center" HorizontalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter Property="Opacity" Value=".88"/></Trigger>
              <Trigger Property="IsPressed" Value="True"><Setter Property="Opacity" Value=".72"/></Trigger>
              <Trigger Property="IsEnabled" Value="False"><Setter Property="Opacity" Value=".45"/></Trigger>
              <Trigger Property="IsKeyboardFocused" Value="True">
                <Setter TargetName="Surface" Property="BorderBrush" Value="White"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style TargetType="CheckBox">
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Foreground" Value="#F7F9FC"/>
      <Setter Property="Margin" Value="0,6"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="CheckBox">
            <DockPanel Background="Transparent">
              <Border Name="Box" Width="18" Height="18" Margin="0,0,10,0" CornerRadius="5"
                      BorderBrush="#9FB4C9" BorderThickness="1" Background="#122334">
                <Path Name="Tick" Visibility="Hidden" Stroke="#102935" StrokeThickness="2"
                      Data="M 0,4 L 4,8 L 11,0" VerticalAlignment="Center" HorizontalAlignment="Center"/>
              </Border>
              <ContentPresenter VerticalAlignment="Center"/>
            </DockPanel>
            <ControlTemplate.Triggers>
              <Trigger Property="IsChecked" Value="True">
                <Setter TargetName="Box" Property="Background" Value="{StaticResource Accent}"/>
                <Setter TargetName="Tick" Property="Visibility" Value="Visible"/>
              </Trigger>
              <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="Box" Property="BorderBrush" Value="#62D6F1"/></Trigger>
              <Trigger Property="IsKeyboardFocused" Value="True"><Setter TargetName="Box" Property="BorderBrush" Value="White"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Grid.Resources>
  <Grid.RowDefinitions><RowDefinition/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
  <ScrollViewer Name="Body" VerticalScrollBarVisibility="Auto" HorizontalScrollBarVisibility="Disabled">
    <StackPanel Margin="26,10,26,12" VerticalAlignment="Center">
      <Grid Margin="0,0,0,10">
        <Grid.ColumnDefinitions><ColumnDefinition/><ColumnDefinition Width="Auto"/></Grid.ColumnDefinitions>
        <StackPanel VerticalAlignment="Center">
          <TextBlock Name="Heading" Foreground="#F7F9FC" FontWeight="SemiBold" FontSize="26"/>
          <TextBlock Name="VersionLabel" Foreground="{StaticResource Accent}" FontSize="13" Margin="0,6,0,0"/>
          <Button Name="LanguageChoice" HorizontalAlignment="Left" FontSize="12" MinWidth="72" Padding="8,3" Margin="0,6,0,0"/>
        </StackPanel>
        <Image Name="Pet" Grid.Column="1" Width="93" Height="101" Stretch="Uniform"
               RenderOptions.BitmapScalingMode="HighQuality"/>
      </Grid>
      <StackPanel Name="Options">
        <Border Name="ErrorBox" CornerRadius="9" Padding="12" Background="#22FF8888" Margin="0,0,0,12">
          <TextBlock Name="ErrorText" Foreground="#FFB7B7"/>
        </Border>
        <TextBlock Name="Details" Margin="0,0,0,14"/>
        <Border CornerRadius="11" Background="#14FFFFFF" Padding="15,12">
          <StackPanel>
            <TextBlock Name="LocationLabel" Foreground="#ABBACD" FontSize="12"/>
            <Grid Margin="0,5,0,9">
              <Grid.ColumnDefinitions><ColumnDefinition/><ColumnDefinition Width="Auto"/></Grid.ColumnDefinitions>
              <TextBox Name="Directory" TextWrapping="Wrap"
                       Background="#122334" Foreground="#F7F9FC" CaretBrush="#7AE0BD" BorderBrush="#637F99"
                       MaxHeight="76" Padding="7,5" FontSize="13" VerticalContentAlignment="Center"
                       VerticalScrollBarVisibility="Auto" HorizontalScrollBarVisibility="Disabled">
                <TextBox.Template>
                  <ControlTemplate TargetType="TextBox">
                    <Border Name="Surface" Background="{TemplateBinding Background}" CornerRadius="6"
                            BorderThickness="1" BorderBrush="{TemplateBinding BorderBrush}">
                      <ScrollViewer Name="PART_ContentHost"/>
                    </Border>
                    <ControlTemplate.Triggers>
                      <Trigger Property="IsKeyboardFocused" Value="True">
                        <Setter TargetName="Surface" Property="BorderBrush" Value="{StaticResource Accent}"/>
                      </Trigger>
                    </ControlTemplate.Triggers>
                  </ControlTemplate>
                </TextBox.Template>
              </TextBox>
              <Button Grid.Column="1" Name="Browse"
                      Margin="8,0,0,0" MinWidth="64" Padding="10,5" VerticalAlignment="Center"/>
            </Grid>
            <TextBlock Name="Summary" Foreground="#A8EDF5" FontSize="13"/>
          </StackPanel>
        </Border>
        <StackPanel Margin="0,10,0,0">
          <CheckBox Name="Follow"><TextBlock Foreground="#F7F9FC"/></CheckBox>
          <CheckBox Name="Shortcut"><TextBlock Foreground="#F7F9FC"/></CheckBox>
          <CheckBox Name="Clear">
            <TextBlock TextWrapping="Wrap" Foreground="#F7F9FC"/>
          </CheckBox>
        </StackPanel>
      </StackPanel>
      <StackPanel Name="Progress" Margin="0,30,0,0">
        <DockPanel>
          <TextBlock Name="Percent" DockPanel.Dock="Right" Foreground="{StaticResource Accent}" Margin="12,0,0,0"/>
          <TextBlock Name="Status"/>
        </DockPanel>
        <ProgressBar Name="Bar" Height="8" Margin="0,14,0,0" Maximum="100">
          <ProgressBar.Template>
            <ControlTemplate TargetType="ProgressBar">
              <Grid Name="PART_Track" Background="#354A5E">
                <Border Name="PART_Indicator" Background="{StaticResource Accent}" HorizontalAlignment="Left"/>
              </Grid>
            </ControlTemplate>
          </ProgressBar.Template>
        </ProgressBar>
      </StackPanel>
      <StackPanel Name="Success" Margin="0,20,0,0">
        <TextBlock Name="Outcome" FontSize="15"/>
      </StackPanel>
    </StackPanel>
  </ScrollViewer>
  <Border Grid.Row="1" Padding="20,15" BorderThickness="0,1,0,0" BorderBrush="#22FFFFFF">
    <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
      <Button Name="Secondary" IsCancel="True" Margin="0,0,10,0"/>
      <Button Name="Primary" Foreground="#0B2B34"/>
    </StackPanel>
  </Border>
</Grid>
""";
}

// Setup targets .NET Framework 4.8, which does not include WPF's OpenFolderDialog.
// Use the system picker in folder mode. No files are created by this dialog.
internal static class FolderPicker
{
    private const uint PickFolders = 0x20, ForceFileSystem = 0x40, NoChangeDir = 0x8, NoRecent = 0x02000000;
    private const uint FileSystemPath = 0x80058000;
    private const int Cancelled = unchecked((int)0x800704C7);

    internal static string Choose(IntPtr owner, string initial)
    {
        var dialog = (IFileDialog)new FileOpenDialog();
        try
        {
            dialog.GetOptions(out uint options);
            dialog.SetOptions(options | PickFolders | ForceFileSystem | NoChangeDir | NoRecent);
            dialog.SetTitle(UiText.Get("选择燕小北安装目录"));
            dialog.SetOkButtonLabel(UiText.Get("选择文件夹"));
            SetInitialFolder(dialog, initial);
            int hr = dialog.Show(owner);
            if (hr == Cancelled) return null;
            Marshal.ThrowExceptionForHR(hr);
            dialog.GetResult(out var item);
            try { return GetPath(item); }
            finally { Marshal.FinalReleaseComObject(item); }
        }
        finally { Marshal.FinalReleaseComObject(dialog); }
    }

    private static void SetInitialFolder(IFileDialog dialog, string path)
    {
        // A new installation's target may not exist yet. Invalid edits must not
        // prevent the user from browsing for a different directory.
        if (string.IsNullOrWhiteSpace(path) || path.Length < 3 || path[1] != ':' || path[2] != '\\') return;
        try
        {
            if (new DriveInfo(path.Substring(0, 3)).DriveType != DriveType.Fixed) return;
            if (!Directory.Exists(path)) path = Path.GetDirectoryName(path);
            if (!Directory.Exists(path)) return;
            Guid iid = typeof(IShellItem).GUID;
            if (SHCreateItemFromParsingName(path, IntPtr.Zero, ref iid, out var item) != 0) return;
            try { dialog.SetFolder(item); }
            finally { Marshal.FinalReleaseComObject(item); }
        }
        catch (Exception ex) when (ex is IOException or ArgumentException or NotSupportedException or COMException
            or UnauthorizedAccessException) { }
    }

    private static string GetPath(IShellItem item)
    {
        item.GetDisplayName(FileSystemPath, out var value);
        try { return Marshal.PtrToStringUni(value); }
        finally { Marshal.FreeCoTaskMem(value); }
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int SHCreateItemFromParsingName(string path, IntPtr context, ref Guid iid, out IShellItem item);

    [ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")]
    private class FileOpenDialog { }

    [ComImport, Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IFileDialog
    {
        [PreserveSig] int Show(IntPtr owner);
        void SetFileTypes(uint count, IntPtr types);
        void SetFileTypeIndex(uint index);
        void GetFileTypeIndex(out uint index);
        void Advise(IntPtr handler, out uint cookie);
        void Unadvise(uint cookie);
        void SetOptions(uint options);
        void GetOptions(out uint options);
        void SetDefaultFolder(IShellItem item);
        void SetFolder(IShellItem item);
        void GetFolder(out IShellItem item);
        void GetCurrentSelection(out IShellItem item);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name);
        void GetFileName(out IntPtr name);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
        void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string label);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string label);
        void GetResult(out IShellItem item);
    }

    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellItem
    {
        void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr value);
        void GetParent(out IShellItem item);
        void GetDisplayName(uint kind, out IntPtr name);
    }
}
