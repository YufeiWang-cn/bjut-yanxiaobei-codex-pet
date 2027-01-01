using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows.Threading;

namespace YanXiaoBei;

// The original Node bridge already emits UTF-8 JSON lines. Consume that stream
// directly. bridge-state.json remains a startup cache and a diagnostic source.
internal sealed class Bridge : IDisposable
{
    private readonly string dataRoot;
    private readonly Dispatcher dispatcher;
    private readonly Action<JsonElement> receive;
    private readonly Action<bool> health;
    private readonly CancellationTokenSource stop = new();
    private Process? current;
    private Task? run;
    private bool disposed;
    private int online;
    private readonly object gate = new();

    internal bool Offline => Volatile.Read(ref online) == 0;

    internal Bridge(string dataRoot, Dispatcher dispatcher, Action<JsonElement> receive, Action<bool> health)
    {
        this.dataRoot = dataRoot;
        this.dispatcher = dispatcher;
        this.receive = receive;
        this.health = health;
    }

    internal static void ValidateRuntime()
    {
        foreach (var name in new[] { "node.exe", "quota-bridge.js", "activity-state.js", "platform-paths.js" })
            if (!File.Exists(Path.Combine(Program.RuntimeRoot, name)))
                throw new FileNotFoundException(UiText.Get("缺少 runtime 下的 ") + name + UiText.Get("，请完整解压后再启动。"));
    }

    internal static ProcessStartInfo StartInfo(string dataRoot)
    {
        var info = new ProcessStartInfo(Program.NodeExe)
        {
            WorkingDirectory = Program.RuntimeRoot, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8
        };
        info.ArgumentList.Add(Path.Combine(Program.RuntimeRoot, "quota-bridge.js"));
        info.Environment["YANXIAOBEI_DATA_DIR"] = dataRoot;
        // An embedded runtime must not execute global Node preloads at startup.
        info.Environment.Remove("NODE_OPTIONS");
        info.Environment.Remove("NODE_PATH");
        return info;
    }

    internal void Start(Func<ProcessStartInfo>? factory = null)
    {
        if (run != null || disposed) throw new InvalidOperationException();
        run = Task.Run(() => Supervise(factory ?? (() => StartInfo(dataRoot)), stop.Token));
    }

    internal static int RetrySeconds(int failures) => Math.Min(30, 1 << Math.Clamp(failures, 0, 5));

    private async Task Supervise(Func<ProcessStartInfo> factory, CancellationToken token)
    {
        int failures = 0;
        while (!token.IsCancellationRequested)
        {
            var started = Stopwatch.GetTimestamp();
            using var child = new Process { StartInfo = factory() };
            try
            {
                if (!child.Start()) throw new IOException(UiText.Get("Node 启动失败"));
                lock (gate)
                {
                    if (token.IsCancellationRequested) break;
                    current = child;
                }
                Volatile.Write(ref online, 1);
                _ = child.StandardError.BaseStream.CopyToAsync(Stream.Null, token);
                // Back-pressure bounds queued UI work, even after a suspended session.
                while (await child.StandardOutput.ReadLineAsync(token).ConfigureAwait(false) is string line)
                {
                    if (line.Length == 0 || line.Length > 4 * 1024 * 1024) continue;
                    try
                    {
                        using var message = JsonDocument.Parse(line);
                        await dispatcher.InvokeAsync(() => receive(message.RootElement),
                            DispatcherPriority.Normal, token).Task.WaitAsync(token).ConfigureAwait(false);
                    }
                    catch (JsonException) { /* A malformed line cannot invalidate the next snapshot. */ }
                }
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { }
            catch (Exception ex) when (ex is IOException or Win32Exception or InvalidOperationException or UnauthorizedAccessException) { }
            finally
            {
                Volatile.Write(ref online, 0);
                lock (gate) { current = null; }
                CloseChild(child);
            }
            if (token.IsCancellationRequested) break;
            if (Stopwatch.GetElapsedTime(started).TotalSeconds >= 15) failures = 0;
            await dispatcher.InvokeAsync(() => health(true), DispatcherPriority.Normal, token).Task.WaitAsync(token).ConfigureAwait(false);
            await Task.Delay(TimeSpan.FromSeconds(RetrySeconds(failures++)), token).ConfigureAwait(false);
        }
    }

    private static void CloseChild(Process child)
    {
        try
        {
            if (child.HasExited) return;
            try { child.StandardInput.Close(); } catch (IOException) { }
            if (!child.WaitForExit(1500)) { child.Kill(entireProcessTree: true); child.WaitForExit(1500); }
        }
        catch (Exception ex) when (ex is InvalidOperationException or Win32Exception or IOException or AggregateException) { }
    }

    internal void Send(string command)
    {
        if (command is not ("refresh" or "clear-ready" or "reconnect")) return;
        try
        {
            lock (gate)
            {
                if (current is { HasExited: false } child)
                {
                    child.StandardInput.WriteLine(command);
                    child.StandardInput.Flush();
                }
            }
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException) { }
    }

    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        stop.Cancel();
        // EOF asks Node to close its private app-server. Do not rely on an
        // outstanding Windows pipe read being interruptible on every machine.
        lock (gate)
        {
            try { current?.StandardInput.Close(); }
            catch (Exception ex) when (ex is IOException or InvalidOperationException) { }
        }
        try
        {
            if (run != null && !run.Wait(1800))
            {
                lock (gate)
                {
                    try { if (current is { HasExited: false } child) child.Kill(entireProcessTree: true); }
                    catch (Exception ex) when (ex is InvalidOperationException or Win32Exception or AggregateException) { }
                }
                run.Wait(1600);
            }
        }
        catch (AggregateException ex) when (ex.GetBaseException() is OperationCanceledException) { }
        finally
        {
            if (run == null || run.IsCompleted) stop.Dispose();
            else _ = run.ContinueWith(_ => stop.Dispose(), TaskScheduler.Default);
        }
    }
}
