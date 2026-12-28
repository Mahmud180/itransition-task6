using System.Text.Json;

namespace Task6.Generation;

public sealed class LocaleStore
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        ReadCommentHandling = JsonCommentHandling.Skip,
    };

    private readonly List<LocaleData> _locales;
    private readonly Dictionary<string, LocaleData> _byCode;

    public LocaleStore(IHostEnvironment environment)
    {
        var dir = Path.Combine(environment.ContentRootPath, "locales");
        _locales = new List<LocaleData>();
        foreach (var file in Directory.GetFiles(dir, "*.json").OrderBy(f => f, StringComparer.OrdinalIgnoreCase))
        {
            var data = JsonSerializer.Deserialize<LocaleData>(File.ReadAllText(file), JsonOptions);
            if (data is null) continue;
            Validate(data, file);
            _locales.Add(data);
        }

        if (_locales.Count == 0) throw new InvalidOperationException($"No locale files found in {dir}.");
        _locales = _locales.OrderBy(l => l.Code == "en-US" ? 0 : 1).ThenBy(l => l.Code, StringComparer.Ordinal).ToList();
        _byCode = _locales.ToDictionary(l => l.Code, StringComparer.OrdinalIgnoreCase);
    }

    public IReadOnlyList<LocaleData> Locales => _locales;

    public LocaleData? Find(string? code)
    {
        if (string.IsNullOrWhiteSpace(code)) return _locales[0];
        return _byCode.TryGetValue(code.Trim(), out var locale) ? locale : null;
    }

    private static void Validate(LocaleData data, string file)
    {
        static void Need(bool ok, string what, string f)
        {
            if (!ok) throw new InvalidOperationException($"Locale file {Path.GetFileName(f)}: {what}");
        }

        Need(!string.IsNullOrWhiteSpace(data.Code), "code is missing", file);
        Need(data.Titles.Patterns.Count > 0 && data.Titles.Phrases.Count > 0, "title patterns/phrases are empty", file);
        Need(data.Genres.Count > 0, "genres are empty", file);
        Need(data.Reviews.Openers.Count > 0, "review openers are empty", file);
        Need(data.Trailer.Fonts.Count > 0 && data.Trailer.Taglines.Count > 0, "trailer words are empty", file);
    }
}

public sealed class ClipCatalog
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public ClipCatalog(IHostEnvironment environment)
    {
        var path = Path.Combine(environment.ContentRootPath, "clips.json");
        Clips = JsonSerializer.Deserialize<List<ClipInfo>>(File.ReadAllText(path), JsonOptions) ?? new List<ClipInfo>();
        if (Clips.Count == 0) throw new InvalidOperationException($"No clips found in {path}.");
    }

    public IReadOnlyList<ClipInfo> Clips { get; }
}
