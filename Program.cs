using System.Globalization;
using System.Text.Json;
using Task6.Generation;

var builder = WebApplication.CreateBuilder(args);

var port = Environment.GetEnvironmentVariable("PORT") ?? "8080";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.AddSingleton<LocaleStore>();
builder.Services.AddSingleton<ClipCatalog>();
builder.Services.AddSingleton<MovieGenerator>();
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
});

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

app.MapGet("/api/locales", (LocaleStore locales) =>
    Results.Ok(locales.Locales.Select(l => new LocaleInfoDto(l.Code, l.Name, l.Ui))));

app.MapGet("/api/movies", (HttpRequest request, LocaleStore locales, MovieGenerator generator) =>
{
    var query = request.Query;

    var locale = locales.Find(query["locale"].FirstOrDefault());
    if (locale is null) return Results.BadRequest(new { error = "Unknown locale." });

    ulong seed = 197346285019283UL;
    string? seedText = query["seed"].FirstOrDefault();
    if (!string.IsNullOrEmpty(seedText))
    {
        if (!ulong.TryParse(seedText, NumberStyles.None, CultureInfo.InvariantCulture, out seed) || seed > MovieGenerator.MaxSeed)
        {
            return Results.BadRequest(new { error = "Seed must be a whole number from 0 to 281474976710655." });
        }
    }

    int page = 1;
    string? pageText = query["page"].FirstOrDefault();
    if (!string.IsNullOrEmpty(pageText))
    {
        if (!int.TryParse(pageText, NumberStyles.None, CultureInfo.InvariantCulture, out page) || page < 1)
        {
            return Results.BadRequest(new { error = "Page must be a positive whole number." });
        }
    }

    if (!TryReadNumber(query["likes"].FirstOrDefault(), 4.5, out double likes) ||
        !TryReadNumber(query["reviews"].FirstOrDefault(), 3.5, out double reviews))
    {
        return Results.BadRequest(new { error = "Likes and reviews must be numbers from 0 to 10." });
    }

    var response = generator.Generate(locale, seed, page, likes, reviews);
    return Results.Ok(response);
});

app.MapFallbackToFile("index.html");

app.Run();

static bool TryReadNumber(string? text, double fallback, out double value)
{
    if (string.IsNullOrEmpty(text))
    {
        value = fallback;
        return true;
    }
    if (!double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out value))
    {
        return false;
    }
    if (double.IsNaN(value) || value < 0 || value > 10)
    {
        return false;
    }
    value = Math.Round(value, 4);
    return true;
}
