using System;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace YanXiaoBei.Setup;

internal sealed class Wizard : Window
{
    private enum Page { Options, Working, Failed, Done }

    private readonly bool uninstall;
    private readonly string operation;
    private readonly Action<bool, bool, bool, Action<string, int>> execute;
    private readonly Func<string> followResult;
    private readonly Grid view;
    private readonly Button primary, secondary;
    private readonly CheckBox follow, shortcut, clear;
    private Page page;
    internal bool Launch { get; private set; }

    internal Wizard(bool uninstall, bool existing, string version, string installDir, string summary,
        bool followDefault, bool desktopDefault, Action<bool, bool, bool, Action<string, int>> execute,
        Func<string> followResult = null)
    {
        this.uninstall = uninstall;
        this.execute = execute;
        this.followResult = followResult;
        operation = uninstall ? "卸载" : existing ? "重新安装" : "安装";
        Title = "燕小北 · " + operation;
        FontFamily = new FontFamily("Microsoft YaHei UI");
        FontSize = 14;
        Background = new SolidColorBrush(Color.FromRgb(20, 36, 53));
        Foreground = Brushes.White;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        UseLayoutRounding = true;
        MinWidth = Math.Min(340, SystemParameters.WorkArea.Width);
        MinHeight = Math.Min(275, SystemParameters.WorkArea.Height);
        Width = Math.Min(520, SystemParameters.WorkArea.Width);
        Height = Math.Min(466, SystemParameters.WorkArea.Height);

        Content = view = (Grid)XamlReader.Parse(Layout);
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("pet.png"))
        {
            if (stream == null) throw new InvalidDataException("安装程序缺少燕小北图像。请重新下载。");
            var pet = new BitmapImage();
            pet.BeginInit();
            pet.CacheOption = BitmapCacheOption.OnLoad;
            pet.StreamSource = stream;
            pet.EndInit();
            pet.Freeze();
            Find<Image>("Pet").Source = pet;
        }
        Find<TextBlock>("VersionLabel").Text = "Windows x64   ·   v" + version.Trim().TrimStart('v');
        Find<TextBlock>("Directory").Text = installDir;
        Find<TextBlock>("Summary").Text = summary;
        Find<TextBlock>("Details").Text = uninstall
            ? "移除安装版和快捷方式。默认保留个人设置，重新安装时可继续使用。"
            : existing ? "修复或更新程序文件，沿用当前用户的个人设置。"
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
        ShowPage(Page.Options);
    }

    private T Find<T>(string name) where T : FrameworkElement => (T)view.FindName(name);
    private static Visibility Visible(bool show) => show ? Visibility.Visible : Visibility.Collapsed;

    private void ShowPage(Page next, string error = "")
    {
        page = next;
        bool busy = next == Page.Working, done = next == Page.Done, failed = next == Page.Failed;
        Find<FrameworkElement>("Options").Visibility = Visible(!busy && !done);
        Find<FrameworkElement>("Progress").Visibility = Visible(busy);
        Find<FrameworkElement>("Success").Visibility = Visible(done);
        Find<FrameworkElement>("ErrorBox").Visibility = Visible(failed);
        Find<FrameworkElement>("Details").Visibility = Visible(!failed);
        Find<TextBlock>("ErrorText").Text = error;
        Find<TextBlock>("Heading").Text = done ? operation + "完成" : busy ? "正在" + operation + "…" : operation + "燕小北";
        Find<TextBlock>("Outcome").Text = !uninstall
            ? "请先打开 Codex 并登录。以后也可以从开始菜单启动燕小北。" + (done ? followResult?.Invoke() : null)
            : clear.IsChecked == true ? "已移除安装版并清除个人设置。已切回旧版的跟随入口将保留。"
            : "已移除安装版。个人设置已保留。" + (done ? followResult?.Invoke() : null);
        primary.Content = done ? "立即启动" : failed ? "重试" : operation;
        primary.Visibility = Visible(!busy && !(done && uninstall));
        primary.Background = (Brush)view.Resources[uninstall ? "Remove" : "Accent"];
        primary.IsDefault = !uninstall && !busy && !done;
        secondary.Content = done ? "完成" : "取消";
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
            "确定清除本机的燕小北个人设置？\n\n窗口位置、面板开关等设置与旧版共用，清除后无法恢复。已切回旧版的跟随入口将保留。Codex 账号和会话不受影响。",
            "燕小北 · 确认清除设置", MessageBoxButton.YesNo, MessageBoxImage.Warning, MessageBoxResult.No) != MessageBoxResult.Yes)
            return;

        bool enable = !uninstall && follow.IsChecked == true, desktop = !uninstall && shortcut.IsChecked == true;
        ShowPage(Page.Working);
        SetProgress("正在准备…", 0);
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
            clear.Visibility != Visible(uninstall) || clear.IsChecked != false)
            throw new InvalidOperationException("Unexpected setup options.");
        foreach (var size in new[] { new Size(502, 425), new Size(306, 226) })
        foreach (var state in new[] { Page.Options, Page.Working, Page.Failed, Page.Done })
        {
            ShowPage(state, "请先右键燕小北，选择“关闭桌宠”，然后重试。");
            SetProgress("正在校验并复制运行环境…", 50);
            view.Measure(size);
            view.Arrange(new Rect(size));
            view.UpdateLayout();
            var body = Find<ScrollViewer>("Body");
            if (body.ViewportHeight < 60 || body.ExtentWidth > body.ViewportWidth + 1 ||
                primary.IsEnabled != (state != Page.Working) || secondary.IsEnabled != (state != Page.Working))
                throw new InvalidOperationException("Setup layout or busy state mismatch.");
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
            <TextBlock Text="安装位置" Foreground="#ABBACD" FontSize="12"/>
            <TextBlock Name="Directory" Foreground="#F7F9FC" Margin="0,3,0,10" FontSize="13"/>
            <TextBlock Name="Summary" Foreground="#A8EDF5" FontSize="13"/>
          </StackPanel>
        </Border>
        <StackPanel Margin="0,10,0,0">
          <CheckBox Name="Follow" Content="由安装版跟随 Codex 启动"/>
          <CheckBox Name="Shortcut" Content="在桌面创建快捷方式"/>
          <CheckBox Name="Clear">
            <TextBlock Text="同时清除燕小北个人设置（影响旧版）" TextWrapping="Wrap" Foreground="#F7F9FC"/>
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
