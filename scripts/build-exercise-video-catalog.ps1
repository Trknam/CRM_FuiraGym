[CmdletBinding()]
param(
    [string]$Container = "gym-crm-postgres",
    [string]$Database = "gymcrm",
    [string]$DbUser = "gymcrm"
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$catalogRoot = Join-Path $projectRoot "data\exercise-catalog"
$sourceRoot = Join-Path $catalogRoot "sources\workout-free-videos-2.0.0"
$datasetPath = Join-Path $sourceRoot "data\exercises.json"
$outputPath = Join-Path $catalogRoot "WORKOUT-FREE-VIDEOS-CATALOG.csv"

if (-not (Test-Path $datasetPath)) { throw "Không tìm thấy dataset: $datasetPath" }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Không tìm thấy Docker CLI." }

$dataset = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($datasetPath))
$sql = @'
SELECT encode(convert_to(COALESCE(json_agg(json_build_object(
  'id', e."id", 'name', e."name", 'muscle', e."muscle",
  'equipment', e."equipment", 'level', e."level"
) ORDER BY e."name"), '[]'::json)::text, 'UTF8'), 'base64')
FROM "Exercise" e WHERE e."isActive" = true;
'@
$base64Lines = $sql | & docker exec -i $Container psql -U $DbUser -d $Database -At
if ($LASTEXITCODE -ne 0) { throw "Không đọc được Exercise từ PostgreSQL." }
$base64Text = ($base64Lines -join '').Trim()
if (-not $base64Text) { throw "PostgreSQL không trả dữ liệu Exercise." }
$crmExercises = ConvertFrom-Json -InputObject ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($base64Text)))

$mediaSql = @'
SELECT encode(convert_to(COALESCE(json_agg(json_build_object(
  'id', m."id",
  'exerciseId', m."exerciseId",
  'exerciseName', e."name",
  'originalName', m."originalName",
  'storageKey', m."storageKey",
  'sourceName', m."sourceName",
  'rightsStatus', m."rightsStatus"
) ORDER BY e."name", m."originalName"), '[]'::json)::text, 'UTF8'), 'base64')
FROM "ExerciseMedia" m
JOIN "Exercise" e ON e."id" = m."exerciseId"
WHERE m."type" = 'VIDEO';
'@
$mediaBase64Lines = $mediaSql | & docker exec -i $Container psql -U $DbUser -d $Database -At
if ($LASTEXITCODE -ne 0) { throw "Không đọc được ExerciseMedia từ PostgreSQL." }
$mediaBase64Text = ($mediaBase64Lines -join '').Trim()
if (-not $mediaBase64Text) { throw "PostgreSQL không trả dữ liệu ExerciseMedia." }
$mediaRecords = ConvertFrom-Json -InputObject ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($mediaBase64Text)))
$mediaIndex = @{}
foreach ($media in $mediaRecords) {
    $mediaIndex["$($media.sourceName)::$($media.originalName)"] = $media
}


function Normalize-Name([string]$Value) {
    if ([string]::IsNullOrWhiteSpace($Value)) { return "" }
    return (($Value.ToLowerInvariant() -replace '[^a-z0-9]+', ' ').Trim() -replace '\s+', ' ')
}

# Chỉ những alias cùng một động tác đã được rà thủ công; biến thể khác dụng cụ/biên độ để riêng.
$aliasBySlug = @{
    "military-press" = "Overhead Shoulder Press"
    "dumbbell-lateral-raise" = "Lateral Raise"
    "barbell-upright-row" = "Upright Row"
    "wide-grip-pull-up" = "Pull Up"
    "barbell-hip-thrust" = "Hip Thrust"
    "good-mornings" = "Good Morning"
    "standing-machine-calf-raise" = "Standing Calf Raise"
    "dumbbell-bench-press" = "Dumbbell Chest Press"
}

$rows = [System.Collections.Generic.List[object]]::new()
foreach ($item in $dataset) {
    $videoRelative = "media/video/$($item.slug).mp4"
    $videoPath = Join-Path $sourceRoot ($videoRelative -replace '/', '\')
    if (-not (Test-Path -LiteralPath $videoPath)) { throw "Thiếu video: $videoPath" }
    $file = Get-Item -LiteralPath $videoPath
    $hash = (Get-FileHash -LiteralPath $videoPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($file.Length -ne [int64]$item.video.bytes -or $hash -ne [string]$item.video.sha256) {
        throw "Sai kích thước hoặc SHA-256: $videoPath"
    }

    $matches = @($crmExercises | Where-Object { (Normalize-Name $_.name) -eq (Normalize-Name $item.name) })
    $matchType = "EXACT_NAME"
    if ($matches.Count -eq 0 -and $aliasBySlug.ContainsKey([string]$item.slug)) {
        $alias = $aliasBySlug[[string]$item.slug]
        $matches = @($crmExercises | Where-Object { (Normalize-Name $_.name) -eq (Normalize-Name $alias) })
        $matchType = "MANUAL_ALIAS_REVIEW"
    }
    if ($matches.Count -eq 0) {
        $matchType = "NEW_CANDIDATE"
    } elseif ($matches.Count -gt 1) {
        $matchType = "MULTIPLE_EXISTING_MATCHES"
    }

    $mediaMatch = $mediaIndex["Workout Free Videos (namnq)::$($item.slug).mp4"]
    $rows.Add([pscustomobject]@{
        SourceExerciseId = $item.id
        SourceSlug = $item.slug
        SourceExerciseName = $item.name
        PrimaryMuscle = $item.primaryMuscle
        SecondaryMuscles = ($item.secondaryMuscles -join "; ")
        Equipment = ($item.equipment -join "; ")
        Level = $item.level
        ExerciseType = $item.type
        JointStress = ($item.jointStress -join "; ")
        CoachingCues = ($item.cues -join " | ")
        VideoFile = "sources/workout-free-videos-2.0.0/$videoRelative"
        VideoBytes = $file.Length
        VideoWidth = $item.video.width
        VideoHeight = $item.video.height
        VideoDurationSeconds = $item.video.durationSec
        SHA256 = $hash
        SourceName = "Workout Free Videos (namnq)"
        SourceUrl = "https://github.com/namnq/workout-free-videos/tree/v2.0.0"
        LicenseName = "CC0 1.0 Universal"
        LicenseUrl = "https://github.com/namnq/workout-free-videos/blob/v2.0.0/LICENSE"
        Attribution = "Not required by CC0; source retained for provenance."
        ExistingExerciseId = if ($mediaMatch) { $mediaMatch.exerciseId } elseif ($matches.Count -eq 1) { $matches[0].id } else { "" }
        ExistingExerciseName = if ($mediaMatch) { $mediaMatch.exerciseName } elseif ($matches.Count -eq 1) { $matches[0].name } else { "" }
        ExerciseMediaId = if ($mediaMatch) { $mediaMatch.id } else { "" }
        DockerStorageKey = if ($mediaMatch) { $mediaMatch.storageKey } else { "" }
        RightsStatus = if ($mediaMatch) { $mediaMatch.rightsStatus } else { "" }
        RuntimeStorage = if ($mediaMatch) { "Docker named volume: exercise_media" } else { "" }
        MatchStatus = $matchType
        ImportStatus = if ($mediaMatch) { "IMPORTED" } else { "SOURCE_ONLY_NOT_IMPORTED" }
    })
}

$commonsRoot = Join-Path $catalogRoot "sources\wikimedia-commons"
$commons = @(
    @{ slug="burpee"; name="Burpee"; muscle="Full Body / Cardio"; equipment="Bodyweight"; level="Beginner"; type="compound"; joints="wrist; shoulder; knee"; file="Burpee.webm"; width=640; height=358; duration=12.161; source="https://commons.wikimedia.org/wiki/File:Burpee.webm"; license="CC BY-SA 4.0"; licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/"; credit="Taco fleur, Wikimedia Commons, CC BY-SA 4.0" },
    @{ slug="crossfit-burpee"; name="CrossFit Burpee"; muscle="Full Body / Cardio"; equipment="Bodyweight"; level="Advanced"; type="compound"; joints="wrist; shoulder; knee"; file="CrossFit_Burpee.webm"; width=640; height=480; duration=13.656; source="https://commons.wikimedia.org/wiki/File:CrossFit_Burpee.webm"; license="CC BY-SA 4.0"; licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/"; credit="Taco fleur, Wikimedia Commons, CC BY-SA 4.0" },
    @{ slug="sprawl"; name="Sprawl"; muscle="Full Body / Cardio"; equipment="Bodyweight"; level="Intermediate"; type="compound"; joints="wrist; shoulder; knee"; file="Sprawl_Exercise.webm"; width=640; height=480; duration=13.848; source="https://commons.wikimedia.org/wiki/File:Sprawl_Exercise.webm"; license="CC BY-SA 4.0"; licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/"; credit="Taco fleur, Wikimedia Commons, CC BY-SA 4.0" },
    @{ slug="kettlebell-farmer-walk"; name="Kettlebell Farmer Walk"; muscle="Forearms / Traps / Core"; equipment="Kettlebell"; level="Beginner"; type="carry"; joints="shoulder; lowBack"; file="Kettlebell_Farmer_Walks.webm"; width=640; height=480; duration=20.397; source="https://commons.wikimedia.org/wiki/File:Kettlebell_Farmer_Walks.webm"; license="CC BY-SA 4.0"; licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/"; credit="Taco fleur, Wikimedia Commons, CC BY-SA 4.0" },
    @{ slug="incline-press"; name="Incline Press"; muscle="Upper Chest / Front Delts / Triceps"; equipment="Barbell / Bench"; level="Intermediate"; type="compound"; joints="shoulder"; file="Incline_press_-_exercise_demonstration_video.webm"; width=1280; height=720; duration=6.0; source="https://commons.wikimedia.org/wiki/File:Incline_press_-_exercise_demonstration_video.webm"; license="CC BY 3.0"; licenseUrl="https://creativecommons.org/licenses/by/3.0/"; credit="FitnessScape, Wikimedia Commons, CC BY 3.0" }
)

foreach ($item in $commons) {
    $videoPath = Join-Path $commonsRoot $item.file
    if (-not (Test-Path -LiteralPath $videoPath)) { throw "Thiếu video Wikimedia Commons: $videoPath" }
    $bytes = [IO.File]::ReadAllBytes($videoPath)
    if ($bytes.Length -lt 4 -or $bytes[0] -ne 0x1A -or $bytes[1] -ne 0x45 -or $bytes[2] -ne 0xDF -or $bytes[3] -ne 0xA3) {
        throw "Chữ ký WebM không hợp lệ: $videoPath"
    }
    $hash = (Get-FileHash -LiteralPath $videoPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $mediaMatch = $mediaIndex["Wikimedia Commons::$($item.file)"]
    $rows.Add([pscustomobject]@{
        SourceExerciseId = "commons:$($item.slug)"
        SourceSlug = $item.slug
        SourceExerciseName = $item.name
        PrimaryMuscle = $item.muscle
        SecondaryMuscles = ""
        Equipment = $item.equipment
        Level = $item.level
        ExerciseType = $item.type
        JointStress = $item.joints
        CoachingCues = ""
        VideoFile = "sources/wikimedia-commons/$($item.file)"
        VideoBytes = $bytes.Length
        VideoWidth = $item.width
        VideoHeight = $item.height
        VideoDurationSeconds = $item.duration
        SHA256 = $hash
        SourceName = "Wikimedia Commons"
        SourceUrl = $item.source
        LicenseName = $item.license
        LicenseUrl = $item.licenseUrl
        Attribution = $item.credit
        ExistingExerciseId = if ($mediaMatch) { $mediaMatch.exerciseId } else { "" }
        ExistingExerciseName = if ($mediaMatch) { $mediaMatch.exerciseName } else { "" }
        ExerciseMediaId = if ($mediaMatch) { $mediaMatch.id } else { "" }
        DockerStorageKey = if ($mediaMatch) { $mediaMatch.storageKey } else { "" }
        RightsStatus = if ($mediaMatch) { $mediaMatch.rightsStatus } else { "" }
        RuntimeStorage = if ($mediaMatch) { "Docker named volume: exercise_media" } else { "" }
        MatchStatus = "NEW_CANDIDATE"
        ImportStatus = if ($mediaMatch) { "IMPORTED" } else { "SOURCE_ONLY_NOT_IMPORTED" }
    })
}

$ymoveRoot = Join-Path $catalogRoot "sources\ymove-exercise-api\free-videos"
$ymoveReadme = Join-Path $ymoveRoot "README.md"
$ymoveAliases = @{
    "barbell-bench-press-122b71" = "Bench Press"
    "barbell-deadlift" = "Deadlift"
    "dumbbell-lateral-raise-27a4de" = "Lateral Raise"
    "hammer-curls" = "Hammer Curl"
    "dumbbell-goblet-squat-202e4f" = "Goblet Squat"
    "goblet-squat-with-kettlebell" = "Goblet Squat"
    "cable-crossover-mid-b24dfe" = "Cable Chest Fly"
    "cable-woodchop-high-to-low-842bc7" = "Cable Wood Chop"
    "seated-cable-row-close-v-bar-bccf4f" = "Seated Cable Row"
    "seated-machine-chest-press" = "Machine Chest Press"
    "cable-rope-face-pull" = "Face Pull"
    "cable-tricep-pushdown" = "Cable Triceps Pushdown"
}
if (-not (Test-Path -LiteralPath $ymoveReadme)) { throw "Không tìm thấy YMove free-videos README." }
foreach ($line in Get-Content -LiteralPath $ymoveReadme -Encoding UTF8) {
    $parsed = [regex]::Match($line, '^\|\s*\[([^\]]+\.mp4)\]\([^)]+\)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|')
    if (-not $parsed.Success) { continue }
    $file = $parsed.Groups[1].Value.Trim()
    $name = $parsed.Groups[2].Value.Trim()
    $muscle = $parsed.Groups[3].Value.Trim()
    $equipment = $parsed.Groups[4].Value.Trim()
    $slug = [IO.Path]::GetFileNameWithoutExtension($file)
    $videoPath = Join-Path $ymoveRoot $file
    if (-not (Test-Path -LiteralPath $videoPath)) { throw "Thiếu YMove video: $videoPath" }
    $bytes = [IO.File]::ReadAllBytes($videoPath)
    if ($bytes.Length -lt 12 -or [Text.Encoding]::ASCII.GetString($bytes, 4, 4) -ne "ftyp") {
        throw "Chữ ký MP4 không hợp lệ: $videoPath"
    }
    $hash = (Get-FileHash -LiteralPath $videoPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $matches = @($crmExercises | Where-Object { (Normalize-Name $_.name) -eq (Normalize-Name $name) })
    $matchType = "EXACT_NAME"
    if ($matches.Count -eq 0 -and $ymoveAliases.ContainsKey($slug)) {
        $alias = $ymoveAliases[$slug]
        $matches = @($crmExercises | Where-Object { (Normalize-Name $_.name) -eq (Normalize-Name $alias) })
        $matchType = "MANUAL_ALIAS_REVIEW"
    }
    if ($matches.Count -eq 0) { $matchType = "NEW_CANDIDATE" }
    elseif ($matches.Count -gt 1) { $matchType = "MULTIPLE_EXISTING_MATCHES" }

    $mediaMatch = $mediaIndex["Your Move (YMove)::$file"]
    $rows.Add([pscustomobject]@{
        SourceExerciseId = "ymove:$slug"
        SourceSlug = $slug
        SourceExerciseName = $name
        PrimaryMuscle = $muscle
        SecondaryMuscles = ""
        Equipment = $equipment
        Level = "Not specified by source"
        ExerciseType = ""
        JointStress = ""
        CoachingCues = ""
        VideoFile = "sources/ymove-exercise-api/free-videos/$file"
        VideoBytes = $bytes.Length
        VideoWidth = 720
        VideoHeight = 1280
        VideoDurationSeconds = ""
        SHA256 = $hash
        SourceName = "Your Move (YMove)"
        SourceUrl = "https://ymove.app/free-exercise-videos"
        LicenseName = "YMove Free Exercise Videos - free commercial use; attribution required; no standalone redistribution"
        LicenseUrl = "https://ymove.app/free-exercise-videos"
        Attribution = "Exercise video by Your Move"
        ExistingExerciseId = if ($mediaMatch) { $mediaMatch.exerciseId } elseif ($matches.Count -eq 1) { $matches[0].id } else { "" }
        ExistingExerciseName = if ($mediaMatch) { $mediaMatch.exerciseName } elseif ($matches.Count -eq 1) { $matches[0].name } else { "" }
        ExerciseMediaId = if ($mediaMatch) { $mediaMatch.id } else { "" }
        DockerStorageKey = if ($mediaMatch) { $mediaMatch.storageKey } else { "" }
        RightsStatus = if ($mediaMatch) { $mediaMatch.rightsStatus } else { "" }
        RuntimeStorage = if ($mediaMatch) { "Docker named volume: exercise_media" } else { "" }
        MatchStatus = $matchType
        ImportStatus = if ($mediaMatch) { "IMPORTED" } else { "SOURCE_ONLY_NOT_IMPORTED" }
    })
}

$rows | Sort-Object SourceExerciseName | Export-Csv -LiteralPath $outputPath -NoTypeInformation -Encoding UTF8
$exact = @($rows | Where-Object MatchStatus -eq "EXACT_NAME").Count
$aliases = @($rows | Where-Object MatchStatus -eq "MANUAL_ALIAS_REVIEW").Count
$new = @($rows | Where-Object MatchStatus -eq "NEW_CANDIDATE").Count
$multiple = @($rows | Where-Object MatchStatus -eq "MULTIPLE_EXISTING_MATCHES").Count
$imported = @($rows | Where-Object ImportStatus -eq "IMPORTED").Count
Write-Host "Đã tạo: $outputPath"
Write-Host "Video: $($rows.Count); khớp tên: $exact; alias: $aliases; bài mới: $new; trùng chưa xử lý: $multiple; đã import: $imported."
Write-Host "Chỉ đọc PostgreSQL; không thay đổi DB hoặc Docker volume."
