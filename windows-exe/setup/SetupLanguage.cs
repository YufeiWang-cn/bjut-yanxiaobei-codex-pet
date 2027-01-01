using System;
using System.IO;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Xml;

namespace YanXiaoBei.Setup;

// Setup runs on .NET Framework. Its JSON reader preserves extension fields and number
// precision without adding a serializer dependency to Setup.exe or Uninstall.exe.
internal static class SetupLanguage
{
    private const int MaxBytes = 4 * 1024 * 1024;

    private static XmlElement Read(string path, out bool exists)
    {
        InstallIdentity.SafeFolder(Path.GetDirectoryName(path));
        exists = InstallIdentity.Regular(path);
        if (exists && new FileInfo(path).Length > MaxBytes) throw new InvalidDataException();
        string json = exists ? File.ReadAllText(path, new UTF8Encoding(false, true)) : "{}";
        var quotas = new XmlDictionaryReaderQuotas
        {
            MaxDepth = 64, MaxStringContentLength = MaxBytes, MaxArrayLength = MaxBytes
        };
        var xml = new XmlDocument { XmlResolver = null, PreserveWhitespace = true };
        using (var reader = JsonReaderWriterFactory.CreateJsonReader(Encoding.UTF8.GetBytes(json), quotas))
            xml.Load(reader);
        var root = xml.DocumentElement;
        if (root.GetAttribute("type") != "object" || root.SelectNodes("language").Count > 1)
            throw new InvalidDataException();
        return root;
    }

    internal static bool IsEnglish(string directory)
    {
        try
        {
            var language = Read(Path.Combine(directory, "ui-settings.json"), out _)["language"];
            return language?.GetAttribute("type") == "string" && language.InnerText == "en";
        }
        catch (Exception) { return false; }
    }

    // Only an explicit language switch on successful interactive setup writes preferences.
    // Install, migration, update and removal otherwise leave the original bytes intact.
    internal static bool TrySave(string directory)
    {
        string temporary = null;
        try
        {
            string path = Path.Combine(directory, "ui-settings.json");
            var root = Read(path, out bool exists);
            var language = root["language"] ?? root.OwnerDocument.CreateElement("language");
            if (language.ParentNode == null) root.AppendChild(language);
            language.RemoveAll();
            language.SetAttribute("type", "string");
            language.InnerText = UiText.Language;
            Directory.CreateDirectory(directory);
            InstallIdentity.SafeFolder(directory);
            string staging = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            using (var output = new FileStream(staging, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                temporary = staging;
                using (var writer = JsonReaderWriterFactory.CreateJsonWriter(output, Encoding.UTF8, false))
                    root.WriteTo(writer);
                if (output.Length > MaxBytes) return false;
            }
            if (exists)
            {
                if (!InstallIdentity.Regular(path)) return false;
                File.Replace(staging, path, null);
            }
            else File.Move(staging, path);
            temporary = null;
            return true;
        }
        catch (Exception) { return false; }
        finally
        {
            if (temporary != null)
                try { File.Delete(temporary); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }
}
