// Window lifetime fixture only. No account, task data or quota responses.
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class Fixture {
    const string Name = "Chrome_WidgetWin_1";
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WindowClass {
        public uint style;
        public IntPtr procedure;
        public int classExtra, windowExtra;
        public IntPtr instance, icon, cursor, background;
        public string menuName, className;
    }
    delegate IntPtr Proc(IntPtr handle, uint msg, IntPtr wp, IntPtr lp);
    static readonly Proc callback = Handle;
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern ushort RegisterClass(ref WindowClass wc);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(
        uint ex, string cls, string title, uint style, int x, int y, int w, int h,
        IntPtr parent, IntPtr menu, IntPtr instance, IntPtr arg);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr DefWindowProc(IntPtr h, uint msg, IntPtr w, IntPtr l);
    static IntPtr Handle(IntPtr h, uint msg, IntPtr w, IntPtr l) {
        if (msg == 2) Application.ExitThread();
        return DefWindowProc(h, msg, w, l);
    }
    [STAThread] static int Main() {
        if (Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT") != "github-hosted") return 2;
        WindowClass wc = new WindowClass();
        wc.instance = Marshal.GetHINSTANCE(typeof(Fixture).Module);
        wc.procedure = Marshal.GetFunctionPointerForDelegate(callback);
        wc.className = Name;
        if (RegisterClass(ref wc) == 0) return 3;
        IntPtr window = CreateWindowEx(0, Name, "Window lifetime fixture", 0x00CF0000, 0, 0, 280, 100,
            IntPtr.Zero, IntPtr.Zero, wc.instance, IntPtr.Zero);
        if (window == IntPtr.Zero) return 4;
        ShowWindow(window, 4);
        ShowWindow(window, 4);
        if (!IsWindowVisible(window)) return 5;
        Application.Run();
        return 0;
    }
}
