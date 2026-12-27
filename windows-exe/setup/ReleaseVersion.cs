using System;
using System.Globalization;
using System.Text.RegularExpressions;

namespace YanXiaoBei;

// Compiled into both the .NET desktop client and the .NET Framework installer.
// The channel check is independent of order: a future beta can be newer than
// a current RC, without being appropriate for users on the RC channel.
internal readonly struct ReleaseVersion : IComparable<ReleaseVersion>
{
    private enum Channel { Beta, Candidate, Stable }
    private readonly Version core;
    private readonly Channel channel;
    private readonly int sequence;

    private ReleaseVersion(Version core, Channel channel, int sequence)
    {
        this.core = core;
        this.channel = channel;
        this.sequence = sequence;
    }

    internal int Major => core.Major;
    internal bool Stable => channel == Channel.Stable;
    internal bool Accepts(ReleaseVersion target) => target.channel >= channel;
    internal bool CanUpgradeTo(ReleaseVersion target) => Accepts(target) && CompareTo(target) < 0;

    internal static ReleaseVersion? Parse(string text)
    {
        if (string.IsNullOrEmpty(text) || text.Length > 40) return null;
        var m = Regex.Match(text, @"\A(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})(?:-(beta|rc)\.([1-9][0-9]{0,7}))?\z");
        if (!m.Success) return null;
        int Part(int i) => int.Parse(m.Groups[i].Value, CultureInfo.InvariantCulture);
        var kind = m.Groups[4].Value switch
        {
            "beta" => Channel.Beta,
            "rc" => Channel.Candidate,
            _ => Channel.Stable
        };
        return new ReleaseVersion(new Version(Part(1), Part(2), Part(3)), kind,
            m.Groups[5].Success ? Part(5) : 0);
    }

    public int CompareTo(ReleaseVersion other)
    {
        int order = core.CompareTo(other.core);
        if (order != 0) return order;
        order = channel.CompareTo(other.channel);
        return order == 0 ? sequence.CompareTo(other.sequence) : order;
    }
}
