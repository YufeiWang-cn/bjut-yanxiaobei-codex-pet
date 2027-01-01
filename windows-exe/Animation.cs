using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace YanXiaoBei;

internal sealed partial class PetWindow
{
    private sealed record Sequence(BitmapImage[] Images, int[] Durations);
    private static readonly string[] States =
        ["idle", "running-right", "running-left", "waving", "jumping", "failed", "waiting", "running", "review"];
    private readonly Dictionary<string, Sequence> sequences = new(StringComparer.Ordinal);
    private readonly DispatcherTimer animation = new(DispatcherPriority.Background);
    private readonly Image pet;
    private string baseState = "idle", playing = "idle";
    private int frame;
    private bool locked;

    private void LoadFrames()
    {
        using var timings = Program.Resource("animation-timing.json");
        using var json = JsonDocument.Parse(timings);
        if (json.RootElement.GetProperty("schemaVersion").GetInt32() != 1)
            throw new InvalidDataException(UiText.Get("动画时间表版本无效"));
        var resources = typeof(Program).Assembly.GetManifestResourceNames();
        foreach (var state in States)
        {
            var names = resources.Where(name => name.Replace('\\','/').StartsWith("frames." + state + "/", StringComparison.Ordinal))
                .Order(StringComparer.Ordinal).ToArray();
            int[] durations = json.RootElement.GetProperty("companion").GetProperty(state)
                .EnumerateArray().Select(value => value.GetInt32()).ToArray();
            if (names.Length == 0 || names.Length != durations.Length || durations.Any(d => d is < 40 or > 5000))
                throw new InvalidDataException(UiText.Format("动画帧与时间表不匹配 {0} ({1}/{2})", state, names.Length, durations.Length));
            // Embedded streams avoid dozens of filesystem probes and never lock the portable directory.
            var images = new BitmapImage[names.Length];
            for (int i = 0; i < names.Length; i++)
            {
                using var stream = Program.Resource(names[i]);
                var image = new BitmapImage();
                image.BeginInit();
                image.CacheOption = BitmapCacheOption.OnLoad;
                image.StreamSource = stream;
                image.EndInit();
                image.Freeze();
                images[i] = image;
            }
            sequences.Add(state, new Sequence(images, durations));
        }
        animation.Tick += (_, _) => RenderFrame((frame + 1) % sequences[playing].Images.Length);
        RenderFrame(0);
    }

    private void RenderFrame(int index)
    {
        frame = index;
        Sequence sequence = sequences[playing];
        pet.Source = sequence.Images[index];
        var duration = TimeSpan.FromMilliseconds(sequence.Durations[index]);
        if (animation.Interval != duration) animation.Interval = duration;
    }

    private void SetPetState(string name)
    {
        baseState = sequences.ContainsKey(name) ? name : "idle";
        if (dragSource == null) Play(baseState);
    }

    private void Play(string state)
    {
        if (playing == state) return;
        playing = state;
        RenderFrame(0);
    }

    private void PauseIfHidden()
    {
        bool play = !disposed && !locked && window.IsVisible && window.WindowState != WindowState.Minimized;
        if (animation.IsEnabled != play) animation.IsEnabled = play;
    }
}
