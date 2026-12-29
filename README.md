# Task 6 - Movie Showcase

Single-page movie showcase for the iTransition C# track. No login and no database: every movie, poster, review, like count and trailer comes from the parameters in the toolbar.

## Run

    dotnet run

Listens on http://localhost:8080 (or the `PORT` environment variable).

Docker:

    docker build -t task6 .
    docker run -p 8080:8080 task6

API checks, with the server running:

    pwsh -NoProfile -File .\test.ps1 -Base http://127.0.0.1:8080

## What it does

- One toolbar row: language (en-US, de-DE, uk-UA), a 48-bit seed with a random seed button, average likes and reviews per movie (0-10, decimals allowed) and a Table / Gallery switch. Everything updates while typing, no Enter or Apply button.
- Table view: 10 movies per page with pagination and expandable rows. An expanded row shows a freeze frame with the title, the like count, the reviews and a Play button for the trailer.
- Gallery view: cards with infinite scroll, each batch is a page. Details are collapsed by default; the trailer opens in a modal player.
- Likes and reviews stay hidden until a row or card is expanded. Changing likes only changes like counts, changing reviews only adds or removes reviews, and a new seed or language changes everything.
- Trailers are 5-10 seconds: stock footage clips, camera moves, colour grading, transitions, animated title and tagline, an end card with cast and release line, and a soundtrack.

## How it works

All random data is generated on the server (`Generation/MovieGenerator.cs`). The browser only gets the data and the trailer recipes and plays them.

- `Rng.Mix` derives a page seed from the user seed, the page number and the locale, and a separate stream per movie for the core data, likes, review count and each review slot.
- `Fractional.Times` turns a fractional average into a whole count: 1.2 gives 1 four times as often as 2, so the displayed counts are integers and the average over many movies matches the input.
- Actor and reviewer names come from Bogus (en, de, uk fakers). Titles, taglines, genres, review sentences and trailer texts come from `locales/*.json`.
- A trailer recipe holds the clips, camera moves, colour grades, transitions, title preset, palette, font, music style and sound cues. The frontend plays it with GSAP and Tone.js on a 1280x720 canvas.

Endpoints:

- `GET /api/locales`
- `GET /api/movies?locale=en-US&seed=197346285019283&page=1&likes=4.5&reviews=3.5`
- `GET /health`

## Third-party stuff

- [Bogus](https://github.com/bchavez/Bogus) 35.6.5 - fake actor and reviewer names
- [GSAP](https://gsap.com/) 3.12.5 - title and tagline animation timeline
- [Tone.js](https://tonejs.github.io/) 14.8.49 - trailer soundtrack
- [ScrollMonitor](https://github.com/stutrek/scrollMonitor) 1.2.11 - triggers the next gallery batch
- Fonts: Bebas Neue, Oswald, Playfair Display, Russo One, Montserrat, Inter (SIL Open Font License), bundled in `wwwroot/fonts`
- 32 stock clips from [Mixkit](https://mixkit.co/free-stock-video/), trimmed to 720p / 24 fps without audio, bundled in `wwwroot/clips`. Sources are listed in [CREDITS.md](CREDITS.md).
