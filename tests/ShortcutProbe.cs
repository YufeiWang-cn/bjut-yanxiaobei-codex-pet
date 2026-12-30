using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

namespace YanXiaoBei.Tests;

// WScript.Shell can turn a non-ANSI working directory into '?' when
// reading a saved shortcut. Check the actual .lnk through IShellLinkW.
public static class ShortcutProbe
{
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    private class ShellLink { }

    [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellLinkW
    {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length, IntPtr findData, int flags);
        void GetIDList(out IntPtr pidl);
        void SetIDList(IntPtr pidl);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder description, int length);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string description);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder directory, int length);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string directory);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder arguments, int length);
    }

    public static void Verify(string file, string target, string arguments, string directory, string description)
    {
        var link = (IShellLinkW)new ShellLink();
        try
        {
            ((IPersistFile)link).Load(file, 0);
            var buffer = new StringBuilder(32768);
            link.GetPath(buffer, buffer.Capacity, IntPtr.Zero, 4);
            Check("target", target, buffer, StringComparison.OrdinalIgnoreCase);
            link.GetArguments(buffer.Clear(), buffer.Capacity);
            Check("arguments", arguments, buffer, StringComparison.Ordinal);
            link.GetWorkingDirectory(buffer.Clear(), buffer.Capacity);
            Check("working directory", directory, buffer, StringComparison.OrdinalIgnoreCase);
            link.GetDescription(buffer.Clear(), buffer.Capacity);
            Check("description", description, buffer, StringComparison.Ordinal);
        }
        finally { Marshal.FinalReleaseComObject(link); }
    }

    private static void Check(string field, string expected, StringBuilder actual, StringComparison comparison)
    {
        if (!string.Equals(expected, actual.ToString(), comparison))
            throw new InvalidDataException("Shortcut " + field + " mismatch: expected [" + expected + "], found [" + actual + "]");
    }
}
