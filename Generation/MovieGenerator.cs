using Bogus;

namespace Task6.Generation;

public sealed class MovieGenerator
{
    public const int PageSize = 10;
    public const ulong MaxSeed = 281474976710655UL; // 2^48 - 1

    private static readonly object BogusLock = new();
    private const ulong CoreTag = 0x434F5245UL;
    private const ulong LikesTag = 0x4C494B45UL;
    private const ulong ReviewsTag = 0x52455657UL;
    private const ulong ReviewCountTag = 0x52564354UL;
    private const ulong ActorTag = 0x41435452UL;
    private const ulong ReviewerTag = 0x52565752UL;

    private static readonly string[] TitlePresets =
    {
        "maskRise", "trackingIn", "letterCascade", "blurFocus", "scaleSlam", "splitSlide",
        "glowIn", "outlineFill", "zoomLetters", "flipIn", "maskDrop", "waveIn",
    };

    private static readonly string[] TaglineAnims = { "fadeUp", "trackingIn", "blurIn", "maskUp" };

    private static readonly Palette[] Palettes =
    {
        new("#F7EAD0", "#FFF6DE", "#CDA04A", "#E4B65C", "#F0C36B"),
        new("#F4F4F0", "#FFFFFF", "#C5CAD2", "#E8E8E4", "#B9CDE8"),
        new("#FFEDE8", "#FFF2EE", "#D8503C", "#E8604A", "#FF6A4A"),
        new("#E8FBFF", "#F2FDFF", "#63CDE3", "#6FD6EA", "#4AC4DE"),
        new("#FFE9C4", "#FFF2D8", "#E58F2A", "#F0A43C", "#F08E28"),
        new("#E9EFFA", "#F5F9FF", "#7B93B5", "#92B2DA", "#6F95C7"),
        new("#F3E9FF", "#FAF2FF", "#9B7BE0", "#B394F0", "#8C6BE0"),
        new("#FDE9F1", "#FFF2F8", "#E07A9E", "#F08FB2", "#E86A96"),
    };

    private readonly LocaleStore _locales;
    private readonly ClipCatalog _clips;

    public MovieGenerator(LocaleStore locales, ClipCatalog clips)
    {
        _locales = locales;
        _clips = clips;
    }

    public MoviesResponse Generate(LocaleData locale, ulong seed, int page, double likesPerMovie, double reviewsPerMovie)
    {
        ulong pageSeed = Rng.Mix(seed, (ulong)page);
        pageSeed = Rng.Mix(pageSeed, LocaleHash(locale.Code));

        var movies = new MovieDto[PageSize];
        for (int i = 0; i < PageSize; i++)
        {
            long index = (long)(page - 1) * PageSize + i + 1;
            ulong movieSeed = Rng.Mix(pageSeed, (ulong)index);
            movies[i] = GenerateMovie(locale, movieSeed, index, likesPerMovie, reviewsPerMovie);
        }

        return new MoviesResponse(locale.Code, seed, page, PageSize, likesPerMovie, reviewsPerMovie, movies);
    }

    private MovieDto GenerateMovie(LocaleData locale, ulong movieSeed, long index, double likesPerMovie, double reviewsPerMovie)
    {
        var core = new Rng(Rng.Mix(movieSeed, CoreTag));
        string title = BuildTitle(locale, core);
        var genre = core.Pick(locale.Genres);
        int actorCount = core.NextInt(2, 5);
        string[] actors = PersonNames(locale.BogusLocale, Rng.Mix(movieSeed, ActorTag), actorCount);
        int year = core.NextInt(1972, 2027);
        var trailer = BuildTrailer(locale, core, title, actors, genre.Mood);

        var likesRng = new Rng(Rng.Mix(movieSeed, LikesTag));
        int likes = likesPerMovie.Times(likesRng);

        var countRng = new Rng(Rng.Mix(movieSeed, ReviewCountTag));
        int reviewCount = reviewsPerMovie.Times(countRng);
        var reviews = new ReviewDto[reviewCount];
        for (int r = 0; r < reviewCount; r++)
        {
            var reviewRng = new Rng(Rng.Mix(movieSeed, ReviewsTag ^ (ulong)(r * 7919 + 17)));
            string author = PersonNames(locale.BogusLocale, Rng.Mix(movieSeed, ReviewerTag + (ulong)r), 1)[0];
            reviews[r] = BuildReview(locale, reviewRng, title, actors, genre.Name, author);
        }

        return new MovieDto(index, title, actors, year, genre.Name, genre.Mood, likes, reviews, trailer);
    }

    private static string BuildTitle(LocaleData locale, Rng rng)
    {
        string pattern = rng.Pick(locale.Titles.Patterns);
        string title = pattern
            .Replace("{phrase}", rng.Pick(locale.Titles.Phrases))
            .Replace("{tail}", rng.Pick(locale.Titles.Tails))
            .Replace("{epilogue}", rng.Pick(locale.Titles.Epilogues));
        if (title.Contains("{suffix}", StringComparison.Ordinal) && locale.Titles.Suffixes.Count > 0)
        {
            title = title.Replace("{suffix}", rng.Pick(locale.Titles.Suffixes));
        }
        return title.Replace("{suffix}", "").Trim();
    }

    private static ReviewDto BuildReview(LocaleData locale, Rng rng, string title, string[] actors, string genre, string author)
    {
        string text = Fill(rng.Pick(locale.Reviews.Openers), title, rng.Pick(actors), genre);
        if (rng.Chance(0.75) && locale.Reviews.Bodies.Count > 0)
        {
            text += " " + Fill(rng.Pick(locale.Reviews.Bodies), title, rng.Pick(actors), genre);
        }
        if (rng.Chance(0.55) && locale.Reviews.Closers.Count > 0)
        {
            text += " " + rng.Pick(locale.Reviews.Closers);
        }
        int score = 3 + rng.NextInt(8);
        return new ReviewDto(author, score, text);
    }

    private static string Fill(string template, string title, string actor, string genre) =>
        template.Replace("{title}", title).Replace("{actor}", actor).Replace("{genre}", genre);

    private static string[] PersonNames(string bogusLocale, ulong seed, int count)
    {
        lock (BogusLock)
        {
            Randomizer.Seed = new Random(unchecked((int)(seed ^ (seed >> 32))));
            var faker = new Faker(bogusLocale);
            var names = new List<string>(count);
            int attempts = 0;
            while (names.Count < count && attempts < count * 30)
            {
                attempts++;
                string name = faker.Name.FirstName() + " " + faker.Name.LastName();
                if (!names.Contains(name)) names.Add(name);
            }
            return names.ToArray();
        }
    }

    private TrailerDto BuildTrailer(LocaleData locale, Rng rng, string title, string[] actors, string mood)
    {
        var pool = _clips.Clips.Where(c => c.Moods.Contains(mood)).ToList();
        if (pool.Count < 3) pool = _clips.Clips.ToList();
        // Skip the near-black clips when there are enough brighter ones, so every scene has visible footage.
        var lit = pool.Where(c => c.Luma >= 30).ToList();
        if (lit.Count >= 3) pool = lit;
        var picked = rng.PickDistinct(pool, 3);
        // The brightest of the three carries the title card, which gets the darker grade.
        var titleClip = picked.OrderByDescending(c => c.Luma).First();
        picked.Remove(titleClip);
        picked.Add(titleClip);

        int s1 = 1800 + rng.NextInt(500);
        int s2 = 1700 + rng.NextInt(500);
        int s3 = 2700 + rng.NextInt(500);
        int s4 = 1300 + rng.NextInt(400);
        double t1 = s1;
        double t2 = s1 + s2;
        double t3 = s1 + s2 + s3;
        double total = s1 + s2 + s3 + s4;

        var trans2 = MakeTransition(rng, new[] { "cut", "fade", "flash", "whip", "zoom" }, 240, 420);
        var trans3 = MakeTransition(rng, new[] { "dipBlack", "flash", "zoom", "fade", "cut" }, 260, 480);
        var trans4 = MakeTransition(rng, new[] { "dipBlack", "fade", "cut", "flash" }, 220, 420);

        double speedA = Math.Round(rng.NextRange(0.85, 1.1), 3);
        double speedB = Math.Round(rng.NextRange(0.9, 1.3), 3);
        double speedC = Math.Round(rng.NextRange(0.7, 1.0), 3);

        var scenes = new[]
        {
            new SceneDto("opening", 0, t1, picked[0].Id, PickOffset(rng, picked[0], s1, speedA), speedA,
                MakeCamera(rng, 0.02, 0.08), MakeGrade(rng, false), null),
            new SceneDto("tagline", t1, t2, picked[1].Id, PickOffset(rng, picked[1], s2, speedB), speedB,
                MakeCamera(rng, 0.03, 0.1), MakeGrade(rng, false), trans2),
            new SceneDto("title", t2, t3, picked[2].Id, PickOffset(rng, picked[2], s3, speedC), speedC,
                MakeCamera(rng, 0.02, 0.08), MakeGrade(rng, true), trans3),
            new SceneDto("end", t3, total, null, 0, 1.0, null, BlackGrade(), trans4),
        };

        var titleStyle = MakeTitleStyle(locale, rng, title, mood);
        string tagline = rng.Pick(locale.Trailer.Taglines);
        string taglineAnim = rng.Pick(TaglineAnims);
        string releaseLine = rng.Pick(locale.Trailer.ReleaseLines);
        string castLabel = rng.Pick(locale.Trailer.CastLabels);
        var audio = MakeAudio(rng, mood, t1, t2, t3, s3, trans2, trans3, trans4);

        return new TrailerDto(
            total,
            scenes,
            titleStyle,
            tagline,
            taglineAnim,
            releaseLine,
            castLabel,
            actors,
            audio,
            new PosterDto(tagline, releaseLine));
    }

    private static int PickOffset(Rng rng, ClipInfo clip, double sceneMs, double speed)
    {
        double needed = sceneMs * speed + 250;
        int max = (int)Math.Max(0, clip.DurationMs - needed);
        return rng.NextInt(0, max + 1);
    }

    private static TransitionDto MakeTransition(Rng rng, string[] types, int minMs, int maxMs) =>
        new(rng.Pick(types), rng.NextInt(minMs, maxMs + 1));

    private static CameraDto MakeCamera(Rng rng, double minZoom, double maxZoom)
    {
        double from = Math.Round(rng.NextRange(1.0, 1.06 + maxZoom), 3);
        double to = Math.Round(Math.Min(1.38, from + rng.NextRange(0.07, maxZoom + 0.1)), 3);
        if (rng.Chance(0.22)) (from, to) = (to, from);
        double drift = rng.NextRange(0.015, 0.045);
        return new CameraDto(
            from,
            to,
            Math.Round(rng.NextRange(-drift, drift), 3),
            Math.Round(rng.NextRange(-drift, drift), 3),
            Math.Round(rng.NextRange(-drift * 0.6, drift * 0.6), 3),
            Math.Round(rng.NextRange(-drift * 0.6, drift * 0.6), 3));
    }

    private static readonly string[] Tints = { "#0B1B3A", "#3A120B", "#0B2E2A", "#2A0B33", "#33260B", "#101820", "#3A2A10" };

    private static GradeDto MakeGrade(Rng rng, bool dark)
    {
        string tint = rng.Pick(Tints);
        return new GradeDto(
            Brightness: Math.Round(dark ? rng.NextRange(0.68, 0.86) : rng.NextRange(0.88, 1.08), 3),
            Contrast: Math.Round(rng.NextRange(1.02, 1.26), 3),
            Saturation: Math.Round(dark ? rng.NextRange(0.62, 0.95) : rng.NextRange(0.82, 1.2), 3),
            Hue: rng.NextInt(-16, 17),
            Sepia: Math.Round(rng.Chance(0.22) ? rng.NextRange(0.1, 0.3) : 0, 3),
            Tint: tint,
            TintAlpha: Math.Round(rng.NextRange(0.08, 0.22), 3),
            Vignette: Math.Round(dark ? rng.NextRange(0.42, 0.68) : rng.NextRange(0.22, 0.48), 3),
            Grain: Math.Round(rng.NextRange(0.06, 0.18), 3),
            Darken: Math.Round(dark ? rng.NextRange(0.24, 0.42) : rng.NextRange(0, 0.08), 3),
            Letterbox: true);
    }

    private static GradeDto BlackGrade() =>
        new(1, 1, 1, 0, 0, "#000000", 0, 0.6, 0.35, 0, true);

    private static TitleStyleDto MakeTitleStyle(LocaleData locale, Rng rng, string title, string mood)
    {
        string preset = rng.Pick(TitlePresets);
        string[] lines = SplitTitle(title, preset, rng);

        var paletteIndices = PalettePool(mood);
        var palette = Palettes[paletteIndices[rng.NextInt(paletteIndices.Length)]];
        string font = rng.Pick(locale.Trailer.Fonts);

        double fontSize = lines.Length == 1 ? rng.NextInt(112, 148) : rng.NextInt(86, 116);
        double letterSpacing = preset == "trackingIn" ? rng.NextRange(0.06, 0.12) : rng.NextRange(0.02, 0.07);
        bool gradient = rng.Chance(0.72) && preset != "outlineFill";
        bool glow = rng.Chance(0.6) || preset == "glowIn";
        bool stroke = rng.Chance(0.28) && preset != "outlineFill";
        double y = lines.Length == 1 ? rng.NextRange(0.46, 0.54) : rng.NextRange(0.42, 0.5);

        return new TitleStyleDto(
            Text: title,
            Lines: lines,
            Preset: preset,
            Font: font,
            FontSize: fontSize,
            LetterSpacing: Math.Round(letterSpacing, 3),
            Color: palette.Primary,
            GradientFrom: gradient ? palette.GradientFrom : null,
            GradientTo: gradient ? palette.GradientTo : null,
            StrokeColor: stroke ? "#0B0B0F" : null,
            StrokeWidth: stroke ? Math.Round(rng.NextRange(1.5, 3), 1) : 0,
            GlowColor: glow ? palette.Glow : null,
            GlowSize: glow ? Math.Round(rng.NextRange(14, 34), 1) : 0,
            Y: Math.Round(y, 3),
            AnimMs: rng.NextInt(680, 1000),
            Accent: palette.Accent);
    }

    private static int[] PalettePool(string mood) => mood switch
    {
        "horror" => new[] { 2, 5, 0, 7 },
        "romance" => new[] { 7, 0, 6, 1 },
        "comedy" => new[] { 0, 4, 7, 3 },
        "scifi" => new[] { 3, 5, 6, 1 },
        "fantasy" => new[] { 0, 6, 3, 4 },
        "action" or "adventure" => new[] { 0, 4, 2, 5, 3 },
        _ => new[] { 0, 1, 2, 3, 4, 5, 6, 7 },
    };

    private static string[] SplitTitle(string title, string preset, Rng rng)
    {
        var words = title.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length <= 1) return new[] { title };
        bool two = preset == "splitSlide"
            || (words.Length >= 3 && rng.Chance(0.55))
            || (words.Length == 2 && rng.Chance(0.35));
        if (!two) return new[] { title };
        int cut = (words.Length + 1) / 2;
        return new[] { string.Join(' ', words.Take(cut)), string.Join(' ', words.Skip(cut)) };
    }

    private static AudioDto MakeAudio(
        Rng rng, string mood, double t1, double t2, double t3, double s3,
        TransitionDto trans2, TransitionDto trans3, TransitionDto trans4)
    {
        (string style, int minBpm, int maxBpm, string mode, int minRoot, int maxRoot) = mood switch
        {
            "action" => ("epic", 96, 118, "minor", 33, 41),
            "adventure" => ("adventure", 88, 108, "major", 36, 44),
            "scifi" => ("scifi", 84, 104, "dorian", 36, 44),
            "fantasy" => ("fantasy", 80, 100, "minor", 34, 42),
            "thriller" => ("tension", 76, 96, "phrygian", 33, 41),
            "crime" => ("crime", 82, 100, "minor", 33, 41),
            "mystery" => ("mystery", 72, 92, "dorian", 35, 43),
            "drama" => ("drama", 64, 82, "minor", 36, 44),
            "horror" => ("horror", 60, 80, "phrygian", 32, 39),
            "comedy" => ("comedy", 100, 124, "major", 48, 56),
            "romance" => ("romance", 72, 92, "major", 44, 52),
            _ => ("drama", 70, 88, "minor", 36, 44),
        };

        int bpm = rng.NextInt(minBpm, maxBpm + 1);
        int root = rng.NextInt(minRoot, maxRoot + 1);
        long seed = (long)(rng.NextUInt64() & 0xFFFFFFFFFFFFFUL);

        double land = t2 + Math.Round(s3 * 0.32);
        var cues = new List<AudioCueDto>();
        if (trans2.Type != "cut") cues.Add(new AudioCueDto("whoosh", t1, t1 + 380));
        cues.Add(new AudioCueDto("riser", Math.Max(0, t2 - 900), land));
        if (trans3.Type != "cut") cues.Add(new AudioCueDto("whoosh", t2, t2 + 380));
        cues.Add(new AudioCueDto("impact", land, land));
        if (style is "epic" or "adventure" or "scifi" or "fantasy" or "horror" or "crime" or "tension")
        {
            cues.Add(new AudioCueDto("braam", land, land + 1600));
        }
        if (style == "horror") cues.Add(new AudioCueDto("thunder", 80, 980));
        if (style is "romance" or "comedy" or "drama") cues.Add(new AudioCueDto("chime", land, land + 700));
        if (trans4.Type != "cut") cues.Add(new AudioCueDto("whoosh", t3, t3 + 340));

        return new AudioDto(style, root, bpm, mode, seed, cues.OrderBy(c => c.AtMs).ToArray());
    }

    private static ulong LocaleHash(string code)
    {
        ulong hash = 14695981039346656037UL;
        foreach (char c in code)
        {
            hash ^= c;
            hash *= 1099511628211UL;
        }
        return hash;
    }

    private sealed record Palette(string Primary, string GradientFrom, string GradientTo, string Accent, string Glow);
}
