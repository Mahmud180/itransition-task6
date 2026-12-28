namespace Task6.Generation;

public sealed class Rng
{
    private ulong _state;

    public Rng(ulong seed) => _state = seed == 0 ? 0x9E3779B97F4A7C15UL : seed;

    // SplitMix64-style mixer, used to combine the user seed with page, locale and record positions.
    public static ulong Mix(ulong a, ulong b)
    {
        ulong z = a + 0x9E3779B97F4A7C15UL * (b * 2UL + 1UL);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBUL;
        return z ^ (z >> 31);
    }

    public ulong NextUInt64()
    {
        ulong z = _state += 0x9E3779B97F4A7C15UL;
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBUL;
        return z ^ (z >> 31);
    }

    public double NextDouble() => (NextUInt64() >> 11) * (1.0 / 9007199254740992.0);

    public int NextInt(int minInclusive, int maxExclusive)
    {
        if (maxExclusive <= minInclusive) return minInclusive;
        ulong range = (ulong)((long)maxExclusive - minInclusive);
        return minInclusive + (int)(((UInt128)NextUInt64() * range) >> 64);
    }

    public int NextInt(int maxExclusive) => NextInt(0, maxExclusive);

    public double NextRange(double min, double max) => min + (max - min) * NextDouble();

    public bool Chance(double probability) => NextDouble() < probability;

    public T Pick<T>(IReadOnlyList<T> items) => items[NextInt(items.Count)];

    public List<T> PickDistinct<T>(IReadOnlyList<T> items, int count)
    {
        var pool = items.ToList();
        var result = new List<T>(Math.Min(count, pool.Count));
        while (result.Count < count && pool.Count > 0)
        {
            int i = NextInt(pool.Count);
            result.Add(pool[i]);
            pool.RemoveAt(i);
        }
        return result;
    }
}

public static class Fractional
{
    // Runs a count a fractional number of times: 3.7 means 3, plus a fourth with probability 0.7.
    public static int Times(this double count, Rng rng)
    {
        if (double.IsNaN(count) || count <= 0) return 0;
        int whole = (int)Math.Floor(count);
        double fraction = count - whole;
        return whole + (fraction > 0 && rng.NextDouble() < fraction ? 1 : 0);
    }
}
