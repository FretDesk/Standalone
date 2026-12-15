namespace FretDesk;

static class SpecialArcade
{
    static readonly string[] names = Enumerable.Range(1, 25).Select(n => "Piano" + n).ToArray();
    static readonly string[] left = ["LeftGreen", "LeftRed", "LeftBlue"], right = ["RightGreen", "RightRed", "RightBlue"];
    public static readonly HashSet<string> Buttons = new(names.Concat(left).Concat(right).Concat(["A", "B", "View", "Start", "Left", "Right", "Up", "Down", "Power"]));
    public static void Keys(ReadOnlySpan<byte> block, byte power, HashSet<string> keys)
    {
        for (int i = 0; i < 25; i++) if ((block[i / 8] & (128 >> (i % 8))) != 0) keys.Add(names[i]);
        if ((power & 128) != 0) keys.Add("Power");
    }
    public static void Deck(int l, int r, bool bottom, bool east, HashSet<string> keys)
    {
        for (int i = 0; i < 3; i++)
        {
            if ((l & (1 << i)) != 0) keys.Add(left[i]);
            if ((r & (1 << i)) != 0) keys.Add(right[i]);
        }
        if (bottom && ((l | r) & 1) == 0) keys.Add("A");
        if (east && ((l | r) & 2) == 0) keys.Add("B");
    }
}
