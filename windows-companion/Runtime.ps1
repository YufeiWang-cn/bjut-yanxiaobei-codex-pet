function Get-CompanionDataRoot {
    if ($env:YANXIAOBEI_DATA_DIR) { return [IO.Path]::GetFullPath($env:YANXIAOBEI_DATA_DIR) }
    return Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'BJUT-YanXiaoBei'
}

function Get-CompanionNode {
    if ($env:NODE_EXE -and (Test-Path -LiteralPath $env:NODE_EXE -PathType Leaf)) { return $env:NODE_EXE }
    $command = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    throw '未找到 Node.js。请安装 Node.js 22 或更高版本并勾选添加到 PATH，或把 NODE_EXE 指向 node.exe，然后重新启动桌宠。'
}

# WScript.Shell can lose characters outside the system ANSI code page even
# when the link filename itself is Unicode. Load the wide COM interface only
# when changing or inspecting a startup shortcut, not on normal pet startup.
function Initialize-CompanionShellLink {
    if ('YanXiaoBei.Script.ShellLink' -as [type]) { return }
    Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

namespace YanXiaoBei.Script
{
    public sealed class ShellLink
    {
        [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
        private class Link { }

        [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IShellLinkW
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length, IntPtr findData, int flags);
            void GetIDList(out IntPtr pidl);
            void SetIDList(IntPtr pidl);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder description, int length);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string description);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string path);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder arguments, int length);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string arguments);
            void GetHotkey(out short key);
            void SetHotkey(short key);
            void GetShowCmd(out int cmd);
            void SetShowCmd(int cmd);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length, out int index);
            void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, int reserved);
            void Resolve(IntPtr hwnd, int flags);
            void SetPath([MarshalAs(UnmanagedType.LPWStr)] string path);
        }

        public string Target, Arguments, WorkingDirectory, Description;
        public int WindowStyle;
        public static ShellLink Read(string path)
        {
            if ((File.GetAttributes(path) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
                throw new IOException("Unexpected startup entry.");
            var link = (IShellLinkW)new Link();
            try
            {
                ((IPersistFile)link).Load(path, 0);
                var value = new ShellLink();
                var text = new StringBuilder(32768);
                link.GetPath(text, text.Capacity, IntPtr.Zero, 4);
                value.Target = text.ToString();
                link.GetArguments(text.Clear(), text.Capacity);
                value.Arguments = text.ToString();
                link.GetWorkingDirectory(text.Clear(), text.Capacity);
                value.WorkingDirectory = text.ToString();
                link.GetDescription(text.Clear(), text.Capacity);
                value.Description = text.ToString();
                link.GetShowCmd(out value.WindowStyle);
                return value;
            }
            finally { Marshal.FinalReleaseComObject(link); }
        }

        public static void Write(string path, string target, string arguments, string directory, string description)
        {
            var link = (IShellLinkW)new Link();
            try
            {
                link.SetPath(target);
                link.SetArguments(arguments);
                link.SetWorkingDirectory(directory);
                link.SetDescription(description);
                link.SetShowCmd(7);
                ((IPersistFile)link).Save(path, true);
            }
            finally { Marshal.FinalReleaseComObject(link); }
        }
    }
}
'@
}

function Get-CompanionLinkOwner([string]$Path, [string]$Entry) {
    if (-not (Test-Path -LiteralPath $Path)) { return 'Absent' }
    Initialize-CompanionShellLink
    try { $link = [YanXiaoBei.Script.ShellLink]::Read($Path) } catch { return 'Foreign' }
    $marked = $link.Description -ceq 'Start BJUT YanXiaoBei when Codex Desktop opens'
    if ($link.Target -ieq (Join-Path ([Environment]::SystemDirectory) 'wscript.exe')) {
        # Old shortcuts may lack a description. In that case accept only the
        # exact local script plus its single watch argument, never another copy.
        if (($marked -or !$link.Description) -and $link.Arguments -ieq ('"' + $Entry + '" watch')) { return 'Current' }
        if ($marked -and $link.Arguments -match '^"(?:[a-z]:\\|\\\\)[^"]+\\windows-companion\\Start\.vbs" watch$') { return 'OtherPet' }
    }
    if ($marked -and $link.Arguments -ceq '--watch' -and $link.Target -match '^(?:[a-z]:\\|\\\\).*\\YanXiaoBei\.exe$') { return 'OtherPet' }
    return 'Foreign'
}

function Set-CompanionFollowLink([string]$Path, [string]$Entry, [switch]$AllowSwitch) {
    Initialize-CompanionShellLink
    $folder = Split-Path -Parent $Entry
    $temporary = Join-Path (Split-Path -Parent $Path) ('.yanxiaobei-' + [guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [YanXiaoBei.Script.ShellLink]::Write($temporary, (Join-Path ([Environment]::SystemDirectory) 'wscript.exe'),
            ('"' + $Entry + '" watch'), $folder, 'Start BJUT YanXiaoBei when Codex Desktop opens')
        $saved = [YanXiaoBei.Script.ShellLink]::Read($temporary)
        if ((Get-CompanionLinkOwner $temporary $Entry) -ne 'Current' -or
            $saved.WorkingDirectory -ine $folder -or $saved.WindowStyle -ne 7) { throw '跟随启动入口校验失败。' }
        $owner = Get-CompanionLinkOwner $Path $Entry
        if ($owner -eq 'Absent') { [IO.File]::Move($temporary, $Path) }
        elseif ($owner -eq 'Current' -or ($AllowSwitch -and $owner -eq 'OtherPet')) {
            [IO.File]::Replace($temporary, $Path, [NullString]::Value)
        } else { throw '同名启动入口已存在，未覆盖。' }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}
