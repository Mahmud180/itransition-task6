namespace Task6.Generation;

public sealed class LocaleData
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string BogusLocale { get; set; } = "en";
    public Dictionary<string, string> Ui { get; set; } = new();
    public TitleWords Titles { get; set; } = new();
    public List<GenreData> Genres { get; set; } = new();
    public ReviewWords Reviews { get; set; } = new();
    public TrailerWords Trailer { get; set; } = new();
}

public sealed class TitleWords
{
    public List<string> Patterns { get; set; } = new();
    public List<string> Phrases { get; set; } = new();
    public List<string> Tails { get; set; } = new();
    public List<string> Epilogues { get; set; } = new();
    public List<string> Suffixes { get; set; } = new();
}

public sealed class GenreData
{
    public string Name { get; set; } = "";
    public string Mood { get; set; } = "";
}

public sealed class ReviewWords
{
    public List<string> Openers { get; set; } = new();
    public List<string> Bodies { get; set; } = new();
    public List<string> Closers { get; set; } = new();
}

public sealed class TrailerWords
{
    public List<string> Fonts { get; set; } = new();
    public List<string> Taglines { get; set; } = new();
    public List<string> ReleaseLines { get; set; } = new();
    public List<string> CastLabels { get; set; } = new();
}

public sealed class ClipInfo
{
    public string Id { get; set; } = "";
    public string File { get; set; } = "";
    public int DurationMs { get; set; }
    public double Luma { get; set; }
    public List<string> Moods { get; set; } = new();
    public string Title { get; set; } = "";
    public string Source { get; set; } = "";
}

public sealed class LocaleInfoDto(string code, string name, Dictionary<string, string> ui)
{
    public string Code { get; } = code;
    public string Name { get; } = name;
    public Dictionary<string, string> Ui { get; } = ui;
}

public sealed record MoviesResponse(
    string Locale,
    ulong Seed,
    int Page,
    int PageSize,
    double LikesPerMovie,
    double ReviewsPerMovie,
    MovieDto[] Movies);

public sealed record MovieDto(
    long Index,
    string Title,
    string[] Actors,
    int Year,
    string Genre,
    string Mood,
    int Likes,
    ReviewDto[] Reviews,
    TrailerDto Trailer);

public sealed record ReviewDto(string Author, int Score, string Text);

public sealed record TrailerDto(
    double DurationMs,
    SceneDto[] Scenes,
    TitleStyleDto Title,
    string Tagline,
    string TaglineAnim,
    string ReleaseLine,
    string CastLabel,
    string[] Cast,
    AudioDto Audio,
    PosterDto Poster);

public sealed record SceneDto(
    string Kind,
    double StartMs,
    double EndMs,
    string? Clip,
    int ClipOffsetMs,
    double Speed,
    CameraDto? Camera,
    GradeDto? Grade,
    TransitionDto? TransitionIn);

public sealed record CameraDto(double ScaleFrom, double ScaleTo, double XFrom, double XTo, double YFrom, double YTo);

public sealed record GradeDto(
    double Brightness,
    double Contrast,
    double Saturation,
    double Hue,
    double Sepia,
    string Tint,
    double TintAlpha,
    double Vignette,
    double Grain,
    double Darken,
    bool Letterbox);

public sealed record TransitionDto(string Type, double DurationMs);

public sealed record TitleStyleDto(
    string Text,
    string[] Lines,
    string Preset,
    string Font,
    double FontSize,
    double LetterSpacing,
    string Color,
    string? GradientFrom,
    string? GradientTo,
    string? StrokeColor,
    double StrokeWidth,
    string? GlowColor,
    double GlowSize,
    double Y,
    double AnimMs,
    string Accent);

public sealed record AudioCueDto(string Type, double AtMs, double EndMs);

public sealed record AudioDto(
    string Style,
    int Root,
    int Bpm,
    string Mode,
    long Seed,
    AudioCueDto[] Cues);

public sealed record PosterDto(string Tagline, string ReleaseLine);
