namespace FretDesk;

static class DrumInputs
{
    // Older Rock Band receivers multiplex cymbals with pads and hat directions.
    public static void Shared(HashSet<string> keys, bool red, bool yellow, bool blue, bool green, bool pad, bool cymbal)
    {
        if (cymbal)
        {
            var up = keys.Remove("Up"); var down = keys.Remove("Down");
            if (pad)
            {
                bool yc = up, bc = down, gc = !up && !down;
                if (yc) keys.Add("YellowCymbal");
                if (bc) keys.Add("BlueCymbal");
                if (gc) keys.Add("GreenCymbal");
                int colors = (red ? 1 : 0) + (yellow ? 1 : 0) + (blue ? 1 : 0) + (green ? 1 : 0);
                if (colors > 1) { yellow &= !yc; blue &= !bc; green &= !gc; }
            }
            else
            {
                if (yellow) keys.Add("YellowCymbal"); if (blue) keys.Add("BlueCymbal"); if (green) keys.Add("GreenCymbal");
                yellow = blue = green = false;
            }
        }
        if (red) keys.Add("RedPad"); if (yellow) keys.Add("YellowPad"); if (blue) keys.Add("BluePad"); if (green) keys.Add("GreenPad");
    }
    public static void Xbox360(ushort mask, HashSet<string> keys)
    {
        for (int i = 0; i < 5; i++) if ((mask & (1 << i)) != 0) keys.Add(Signals.Xbox[i]);
        if ((mask & 32) != 0) keys.Add("Select");
        if ((mask & 256) != 0) keys.Add("Kick"); if ((mask & 64) != 0) keys.Add("Kick2");
        Shared(keys, (mask & 8192) != 0, (mask & 32768) != 0, (mask & 16384) != 0, (mask & 4096) != 0, (mask & 128) != 0, (mask & 512) != 0);
    }
    public static void Usb(int mask, ReadOnlySpan<byte> data, bool distinct, HashSet<string> keys)
    {
        if (distinct)
        {
            if ((mask & 256) != 0) keys.Add("Kick"); if ((mask & 512) != 0) keys.Add("Kick2");
            if (data[42] != 0) keys.Add("RedPad"); if (data[43] != 0) keys.Add("BluePad");
            if (data[44] != 0) keys.Add("YellowPad"); if (data[45] != 0) keys.Add("GreenPad");
            if (data[46] != 0) keys.Add("YellowCymbal"); if (data[47] != 0) keys.Add("BlueCymbal"); if (data[48] != 0) keys.Add("GreenCymbal");
            if ((mask & 32) != 0) keys.Add("Green"); if ((mask & 64) != 0) keys.Add("Red");
            if ((mask & 16) != 0) keys.Add("Blue"); if ((mask & 128) != 0) keys.Add("Yellow");
        }
        else
        {
            if ((mask & 16) != 0) keys.Add("Kick"); if ((mask & 32) != 0) keys.Add("Kick2");
            Shared(keys, (mask & 4) != 0, (mask & 8) != 0, (mask & 1) != 0, (mask & 2) != 0, (mask & 1024) != 0, (mask & 2048) != 0);
        }
    }
}
