param(
    [string]$Base = "http://127.0.0.1:6100"
)

$script:passed = 0
$script:failed = 0

function Check([string]$name, [bool]$condition, [string]$detail = "") {
    if ($condition) {
        $script:passed++
    } else {
        $script:failed++
        Write-Host "FAIL: $name $detail"
    }
}

function Get-Movies([string]$query) {
    $r = Invoke-WebRequest -Uri "$Base/api/movies?$query" -TimeoutSec 30
    return [System.Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
}

function Parse([string]$json) {
    return $json | ConvertFrom-Json
}

$default = "locale=en-US&seed=197346285019283&page=1&likes=4.5&reviews=3.5"
$j0 = Get-Movies $default
$m0 = Parse $j0

# --- basic shape ---
Check "10 movies per page" ($m0.movies.Count -eq 10)
Check "page meta" ($m0.page -eq 1 -and $m0.pageSize -eq 10 -and $m0.seed -eq 197346285019283)
Check "indices 1..10" ((($m0.movies | ForEach-Object { $_.index }) -join ',') -eq '1,2,3,4,5,6,7,8,9,10')
Check "titles are unique on a page" (($m0.movies.title | Select-Object -Unique).Count -eq 10)
Check "actors 2..4" (($m0.movies | Where-Object { $_.actors.Count -lt 2 -or $_.actors.Count -gt 4 }).Count -eq 0)
Check "years in range" (($m0.movies | Where-Object { $_.year -lt 1972 -or $_.year -gt 2026 }).Count -eq 0)
Check "likes integer 0..10" (($m0.movies | Where-Object { $_.likes -lt 0 -or $_.likes -gt 10 -or ($_.likes % 1) -ne 0 }).Count -eq 0)
Check "reviews 0..10" (($m0.movies | Where-Object { $_.reviews.Count -gt 10 }).Count -eq 0)
Check "no unfilled placeholders" ((($j0 -split '\{')[1..99] | Where-Object { $_ -match '^(title|actor|genre|phrase|tail|epilogue|suffix)\}' }).Count -eq 0)

# --- determinism ---
$j0b = Get-Movies $default
Check "same request gives identical JSON" ($j0 -eq $j0b)

# --- seed and page ---
$jSeed = Get-Movies "locale=en-US&seed=197346285019284&page=1&likes=4.5&reviews=3.5"
$mSeed = Parse $jSeed
$sameTitle = 0
for ($i = 0; $i -lt 10; $i++) { if ($mSeed.movies[$i].title -eq $m0.movies[$i].title) { $sameTitle++ } }
Check "changing seed changes titles" ($sameTitle -eq 0)

$jMax = Get-Movies "locale=en-US&seed=281474976710655&page=1&likes=4.5&reviews=3.5"
Check "48-bit max seed accepted" ((Parse $jMax).seed -eq 281474976710655)

$mPage2 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=2&likes=4.5&reviews=3.5")
Check "page 2 indices 11..20" ((($mPage2.movies | ForEach-Object { $_.index }) -join ',') -eq '11,12,13,14,15,16,17,18,19,20')
Check "page 2 has its own movies" (($mPage2.movies[0].title -ne $m0.movies[0].title) -or ($mPage2.movies[0].trailer.title.lines[0] -ne $m0.movies[0].trailer.title.lines[0]))
$mPage1Again = Parse (Get-Movies $default)
Check "returning to page 1 gives same data" ($mPage1Again.movies[0].title -eq $m0.movies[0].title)

# --- locales ---
$mDe = Parse (Get-Movies "locale=de-DE&seed=197346285019283&page=1&likes=4.5&reviews=3.5")
$mUk = Parse (Get-Movies "locale=uk-UA&seed=197346285019283&page=1&likes=4.5&reviews=3.5")
Check "de-DE echoes locale" ($mDe.locale -eq 'de-DE')
Check "uk-UA echoes locale" ($mUk.locale -eq 'uk-UA')
Check "locales generate independently" ($mDe.movies[0].title -ne $m0.movies[0].title -and $mUk.movies[0].title -ne $m0.movies[0].title -and $mDe.movies[0].title -ne $mUk.movies[0].title)
$ukCyr = ($mUk.movies | Where-Object { $_.title -match '[А-Яа-яІіЇїЄєҐґ]' }).Count
$deAll = ($mDe.movies + $mDe.movies[0].reviews + $mDe.movies[0].trailer.taglines | Out-String)
Check "uk-UA titles use Cyrillic" ($ukCyr -eq 10)
Check "uk-UA locale fonts support Cyrillic set" (-not ($mUk.movies | Where-Object { $_.trailer.title.font -eq 'Bebas Neue' }).Count)
Check "de-DE genres localized" (($mDe.movies | Where-Object { $_.genre -in @('Abenteuer','Krimi','Komödie','Romanze','Science-Fiction','Fantasy','Action','Thriller','Mystery','Drama','Horror') }).Count -eq 10)
Check "de-DE review authors" (($mDe.movies[0].reviews.Count -eq 0) -or ($mDe.movies[0].reviews[0].author.Length -gt 3))
Check "uk-UA reviews localized" (($mUk.movies | Where-Object { $_.reviews.Count -gt 0 } | ForEach-Object { $_.reviews } | Where-Object { $_.text -match '[А-Яа-яІіЇїЄєҐґ]' }).Count -gt 0)

# --- likes independence and fractional distribution ---
$mLike0 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=1&likes=0&reviews=3.5")
$mLike10 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=1&likes=10&reviews=3.5")
$mLike2 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=1&likes=2.3&reviews=3.5")
function CoreJson($m) {
    return ($m.movies | ForEach-Object { "$($_.index)|$($_.title)|$($_.actors -join ',')|$($_.year)|$($_.genre)|$($_.mood)|$($_.reviews | ConvertTo-Json -Compress)|$($_.trailer | ConvertTo-Json -Depth 8 -Compress)" }) -join "`n"
}
Check "likes change leaves core and reviews intact" ((CoreJson $m0) -eq (CoreJson $mLike0) -and (CoreJson $m0) -eq (CoreJson $mLike10) -and (CoreJson $m0) -eq (CoreJson $mLike2))
Check "likes=0 gives zeros" (($mLike0.movies | Where-Object { $_.likes -ne 0 }).Count -eq 0)
Check "likes=10 gives tens" (($mLike10.movies | Where-Object { $_.likes -ne 10 }).Count -eq 0)
Check "likes change updates counts" ((($m0.movies | ForEach-Object { $_.likes }) -join ',') -ne (($mLike2.movies | ForEach-Object { $_.likes }) -join ','))

$sumL = 0; $nL = 0; $valuesL = @{}
for ($p = 1; $p -le 50; $p++) {
    $mp = Parse (Get-Movies "locale=en-US&seed=777&page=$p&likes=3.7&reviews=0")
    foreach ($mv in $mp.movies) {
        $sumL += $mv.likes; $nL++
        $valuesL[[int]$mv.likes] = 1
    }
}
$avgL = $sumL / $nL
Check "fractional likes average near 3.7" ([Math]::Abs($avgL - 3.7) -lt 0.12) "avg=$([Math]::Round($avgL,3))"
Check "fractional likes only produce 3 or 4" ((($valuesL.Keys | Sort-Object) -join ',') -eq '3,4')

$sumL5 = 0; $nL5 = 0; $valuesL5 = @{}
for ($p = 1; $p -le 40; $p++) {
    $mp = Parse (Get-Movies "locale=en-US&seed=778&page=$p&likes=0.5&reviews=0")
    foreach ($mv in $mp.movies) { $sumL5 += $mv.likes; $nL5++; $valuesL5[[int]$mv.likes] = 1 }
}
Check "likes 0.5 average near half" ([Math]::Abs(($sumL5 / $nL5) - 0.5) -lt 0.09) "avg=$([Math]::Round($sumL5 / $nL5,3))"
Check "likes 0.5 only produce 0 or 1" ((($valuesL5.Keys | Sort-Object) -join ',') -eq '0,1')

# --- reviews independence, prefix stability, distribution ---
$mRev0 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=1&likes=4.5&reviews=0")
$mRev2 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=1&likes=4.5&reviews=2")
$mRev6 = Parse (Get-Movies "locale=en-US&seed=197346285019283&page=1&likes=4.5&reviews=6")
Check "reviews=0 gives none" (($mRev0.movies | Where-Object { $_.reviews.Count -ne 0 }).Count -eq 0)
function CoreNoReviews($m) {
    return ($m.movies | ForEach-Object { "$($_.index)|$($_.title)|$($_.actors -join ',')|$($_.year)|$($_.genre)|$($_.likes)|$($_.trailer | ConvertTo-Json -Depth 8 -Compress)" }) -join "`n"
}
Check "reviews change leaves core and likes intact" ((CoreNoReviews $m0) -eq (CoreNoReviews $mRev0) -and (CoreNoReviews $m0) -eq (CoreNoReviews $mRev2) -and (CoreNoReviews $m0) -eq (CoreNoReviews $mRev6))
Check "reviews=2 gives exactly 2 each" (($mRev2.movies | Where-Object { $_.reviews.Count -ne 2 }).Count -eq 0)
Check "reviews=6 gives exactly 6 each" (($mRev6.movies | Where-Object { $_.reviews.Count -ne 6 }).Count -eq 0)
$prefixOk = $true
for ($i = 0; $i -lt 10; $i++) {
    for ($r = 0; $r -lt 2; $r++) {
        if (($mRev2.movies[$i].reviews[$r] | ConvertTo-Json -Compress) -ne ($mRev6.movies[$i].reviews[$r] | ConvertTo-Json -Compress)) { $prefixOk = $false }
        if (($mRev2.movies[$i].reviews[$r] | ConvertTo-Json -Compress) -ne ($m0.movies[$i].reviews[$r] | ConvertTo-Json -Compress)) { $prefixOk = $false }
    }
    for ($r = 0; $r -lt 3; $r++) {
        if (($m0.movies[$i].reviews[$r] | ConvertTo-Json -Compress) -ne ($mRev6.movies[$i].reviews[$r] | ConvertTo-Json -Compress)) { $prefixOk = $false }
    }
}
Check "reviews are prefix-stable when count grows or shrinks" $prefixOk
Check "review scores 3..10" (($mRev6.movies.reviews | Where-Object { $_.score -lt 3 -or $_.score -gt 10 }).Count -eq 0)

$sumR = 0; $nR = 0; $valuesR = @{}
for ($p = 1; $p -le 50; $p++) {
    $mp = Parse (Get-Movies "locale=uk-UA&seed=555&page=$p&likes=0&reviews=2.7")
    foreach ($mv in $mp.movies) { $sumR += $mv.reviews.Count; $nR++; $valuesR[$mv.reviews.Count] = 1 }
}
$avgR = $sumR / $nR
Check "fractional reviews average near 2.7" ([Math]::Abs($avgR - 2.7) -lt 0.12) "avg=$([Math]::Round($avgR,3))"
Check "fractional reviews only produce 2 or 3" ((($valuesR.Keys | Sort-Object) -join ',') -eq '2,3')

# --- trailer recipe sanity ---
$clipInfo = Get-Content (Join-Path $PSScriptRoot 'clips.json') -Raw | ConvertFrom-Json
$clipsById = @{}
foreach ($c in $clipInfo) { $clipsById[$c.id] = $c }
$trailerOk = $true
$badReason = ""
for ($p = 1; $p -le 6; $p++) {
    foreach ($loc in 'en-US', 'de-DE', 'uk-UA') {
        $mp = Parse (Get-Movies "locale=$loc&seed=424242&page=$p&likes=5&reviews=5")
        foreach ($mv in $mp.movies) {
            $t = $mv.trailer
            $sc = $t.scenes
            if ($sc.Count -ne 4) { $trailerOk = $false; $badReason = "scene count" }
            if ($sc[0].kind -ne 'opening' -or $sc[1].kind -ne 'tagline' -or $sc[2].kind -ne 'title' -or $sc[3].kind -ne 'end') { $trailerOk = $false; $badReason = "kinds" }
            if ([Math]::Abs($sc[0].startMs) -gt 0.01 -or [Math]::Abs($sc[3].endMs - $t.durationMs) -gt 0.01) { $trailerOk = $false; $badReason = "bounds" }
            for ($i = 0; $i -lt 3; $i++) { if ([Math]::Abs($sc[$i].endMs - $sc[$i + 1].startMs) -gt 0.01) { $trailerOk = $false; $badReason = "gap" } }
            if ($t.durationMs -lt 5000 -or $t.durationMs -gt 10000) { $trailerOk = $false; $badReason = "duration $($t.durationMs)" }
            if (($t.title.lines -join ' ') -ne $t.title.text) { $trailerOk = $false; $badReason = "title lines" }
            if ($t.title.text -ne $mv.title) { $trailerOk = $false; $badReason = "title mismatch" }
            foreach ($s in $sc) {
                if ($s.clip) {
                    $ci = $clipsById[$s.clip]
                    if (-not $ci) { $trailerOk = $false; $badReason = "unknown clip $($s.clip)"; continue }
                    if (-not $ci.moods.Contains($mv.mood)) { $trailerOk = $false; $badReason = "clip mood mismatch" }
                    $need = ($s.endMs - $s.startMs) / 1000 * $s.speed * 1000
                    if ($s.clipOffsetMs + $need -gt $ci.durationMs + 1) { $trailerOk = $false; $badReason = "clip overflow $($s.clip) $($s.clipOffsetMs)+$need>$($ci.durationMs)" }
                }
            }
            $land = $sc[2].startMs + [Math]::Round(($sc[2].endMs - $sc[2].startMs) * 0.32)
            if (-not ($t.audio.cues | Where-Object { $_.type -eq 'impact' -and [Math]::Abs($_.atMs - $land) -lt 1 })) { $trailerOk = $false; $badReason = "impact cue" }
            if (-not ($t.audio.cues | Where-Object { $_.type -eq 'riser' })) { $trailerOk = $false; $badReason = "riser cue" }
            if ($t.audio.bpm -lt 60 -or $t.audio.bpm -gt 130) { $trailerOk = $false; $badReason = "bpm" }
            if (-not $t.title.font) { $trailerOk = $false; $badReason = "font" }
            if ($t.scenes[0].clip -eq $t.scenes[1].clip -or $t.scenes[1].clip -eq $t.scenes[2].clip -or $t.scenes[0].clip -eq $t.scenes[2].clip) { $trailerOk = $false; $badReason = "clips not distinct" }
            if ($mv.reviews.Count -gt 0 -and -not $t.poster.tagline) { $trailerOk = $false; $badReason = "poster" }
        }
    }
}
Check "trailer recipes are valid across locales and pages" $trailerOk $badReason

$moodPresets = @{}
for ($p = 1; $p -le 4; $p++) {
    $mp = Parse (Get-Movies "locale=en-US&seed=9001&page=$p&likes=5&reviews=0")
    foreach ($mv in $mp.movies) { $moodPresets[$mv.trailer.title.preset] = 1 }
}
Check "title presets vary" ($moodPresets.Keys.Count -ge 5) "presets=$($moodPresets.Keys.Count)"

# --- validation ---
function Status([string]$query) {
    try {
        $r = Invoke-WebRequest -Uri "$Base/api/movies?$query" -TimeoutSec 15 -SkipHttpErrorCheck
        return [int]$r.StatusCode
    } catch { return 0 }
}
Check "seed above 48 bits rejected" ((Status "locale=en-US&seed=281474976710656&page=1&likes=4&reviews=4") -eq 400)
Check "negative seed rejected" ((Status "locale=en-US&seed=-1&page=1&likes=4&reviews=4") -eq 400)
Check "text seed rejected" ((Status "locale=en-US&seed=abc&page=1&likes=4&reviews=4") -eq 400)
Check "page 0 rejected" ((Status "locale=en-US&seed=1&page=0&likes=4&reviews=4") -eq 400)
Check "likes 11 rejected" ((Status "locale=en-US&seed=1&page=1&likes=11&reviews=4") -eq 400)
Check "reviews -1 rejected" ((Status "locale=en-US&seed=1&page=1&likes=4&reviews=-1") -eq 400)
Check "unknown locale rejected" ((Status "locale=xx-XX&seed=1&page=1&likes=4&reviews=4") -eq 400)
Check "health endpoint" ((Invoke-RestMethod "$Base/health" -TimeoutSec 10).status -eq 'ok')
$locales = Invoke-RestMethod "$Base/api/locales" -TimeoutSec 10
Check "locales endpoint lists 3 locales with UI strings" ($locales.Count -eq 3 -and ($locales | Where-Object { $_.ui.seed }).Count -eq 3)
Check "locale UI strings translated" (($locales | Where-Object { $_.code -eq 'uk-UA' }).ui.heading -ne ($locales | Where-Object { $_.code -eq 'en-US' }).ui.heading)

Write-Host ""
Write-Host "passed=$($script:passed) failed=$($script:failed)"
if ($script:failed -gt 0) { exit 1 }
