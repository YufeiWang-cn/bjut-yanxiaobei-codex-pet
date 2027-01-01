using System.IO;
using System.Text.Json;

namespace YanXiaoBei;

// Keep fields understood only by older or newer builds. No migration write is
// needed at install time, and an existing file is replaced only after a save.
internal static class Preferences
{
    internal static bool IsEnglish(string root)
    {
        try
        {
            var file = new FileInfo(Path.Combine(root, "ui-settings.json"));
            if (!file.Exists || file.Length > 4 * 1024 * 1024 || (file.Attributes & FileAttributes.ReparsePoint) != 0) return false;
            using var json = JsonDocument.Parse(File.ReadAllText(file.FullName));
            return json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("language", out var value) &&
                value.ValueKind == JsonValueKind.String && value.ValueEquals("en");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return false; }
    }

    internal static void Save(string path, object changes)
    {
        JsonElement previous = default;
        if (File.Exists(path))
        {
            var file = new FileInfo(path);
            if ((file.Attributes & FileAttributes.ReparsePoint) != 0 || file.Length > 4 * 1024 * 1024)
                throw new IOException(UiText.Get("原设置文件过大或为链接，未覆盖。"));
            try { previous = JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(path)); }
            catch (JsonException) { } // Explicitly saving can repair an unreadable legacy preference.
        }
        var updates = JsonSerializer.SerializeToElement(changes);
        string temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        bool created = false;
        try
        {
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                created = true;
                using var output = new Utf8JsonWriter(stream);
                output.WriteStartObject();
                if (previous.ValueKind == JsonValueKind.Object)
                    foreach (var item in previous.EnumerateObject())
                        if (!updates.TryGetProperty(item.Name, out _)) item.WriteTo(output);
                foreach (var item in updates.EnumerateObject()) item.WriteTo(output);
                output.WriteEndObject();
            }
            File.Move(temporary, path, true);
            created = false;
        }
        finally { if (created) File.Delete(temporary); }
    }
}
