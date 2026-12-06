[CmdletBinding()]
param(
    [string]$Container = "gym-crm-postgres",
    [string]$Database = "gymcrm",
    [string]$DbUser = "gymcrm"
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$catalogRoot = Join-Path $projectRoot "data\exercise-catalog"
$datasetPath = Join-Path $catalogRoot "repdb-free\free.json"
$outputPath = Join-Path $catalogRoot "EXERCISE-MEDIA-INDEX.csv"

if (-not (Test-Path $datasetPath)) {
    throw "Không tìm thấy RepDB Free dataset: $datasetPath"
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Không tìm thấy Docker CLI." }

$dataset = Get-Content -Raw -LiteralPath $datasetPath | ConvertFrom-Json
$repdbBySlug = @{}
foreach ($item in $dataset.exercises) { $repdbBySlug[$item.id] = $item }

$sql = @'
SELECT encode(convert_to(COALESCE(
  json_agg(
    json_build_object(
      'exerciseId', e."id",
      'exerciseName', e."name",
      'mediaId', m."id",
      'mediaType', m."type",
      'originalName', m."originalName",
      'storageKey', m."storageKey",
      'rightsStatus', m."rightsStatus",
      'sourceName', m."sourceName",
      'sourceUrl', m."sourceUrl",
      'licenseName', m."licenseName",
      'licenseUrl', m."licenseUrl",
      'attribution', m."attribution"
    )
    ORDER BY e."name", m."sortOrder", m."createdAt"
  ),
  '[]'::json
)::text, 'UTF8'), 'base64')
FROM "Exercise" e
LEFT JOIN "ExerciseMedia" m ON m."exerciseId" = e."id";
'@

$base64Lines = $sql | & docker exec -i $Container psql -U $DbUser -d $Database -At
if ($LASTEXITCODE -ne 0) { throw "Không đọc được dữ liệu Exercise/ExerciseMedia từ PostgreSQL." }
$base64Text = ($base64Lines -join '').Trim()
if (-not $base64Text) { throw "PostgreSQL không trả về dữ liệu." }
$jsonText = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($base64Text))
$records = ConvertFrom-Json -InputObject $jsonText

function Normalize-ExerciseName([string]$Value) {
    if ([string]::IsNullOrWhiteSpace($Value)) { return "" }
    return (($Value.ToLowerInvariant() -replace '[^a-z0-9]+', ' ').Trim() -replace '\s+', ' ')
}

$groups = $records | Group-Object -Property exerciseId
$exportRows = [System.Collections.Generic.List[object]]::new()

foreach ($group in $groups) {
    $first = $group.Group[0]
    $mediaRows = @($group.Group | Where-Object { -not [string]::IsNullOrWhiteSpace($_.mediaId) })

    $slugCandidates = [System.Collections.Generic.List[string]]::new()
    foreach ($media in $mediaRows) {
        if ($media.sourceName -eq "RepDB" -and $media.originalName -match '\.webp$') {
            $stem = [IO.Path]::GetFileNameWithoutExtension($media.originalName)
            $slug = $stem -replace '-(start|peak|main)$', ''
            if ($repdbBySlug.ContainsKey($slug) -and -not $slugCandidates.Contains($slug)) {
                $slugCandidates.Add($slug)
            }
        }
    }

    if ($slugCandidates.Count -eq 0) {
        $normalizedName = Normalize-ExerciseName $first.exerciseName
        foreach ($candidate in $dataset.exercises) {
            if ((Normalize-ExerciseName $candidate.name_en) -eq $normalizedName -and
                -not $slugCandidates.Contains([string]$candidate.id)) {
                $slugCandidates.Add([string]$candidate.id)
            }
        }
    }

    $mappingConfidence = "UNMATCHED"
    $repdbSlug = ""
    $repdbName = ""
    $repdbSourceFiles = ""
    $repdbFilesPresent = ""
    if ($slugCandidates.Count -eq 1) {
        $repdbSlug = $slugCandidates[0]
        $repdbName = [string]$repdbBySlug[$repdbSlug].name_en
        $variants = @($repdbBySlug[$repdbSlug].images.flat)
        if ($variants.Count -gt 0) {
            $sourceFiles = @($variants | ForEach-Object {
                "repdb-free/images/flat/$repdbSlug-$_.webp"
            })
            $repdbSourceFiles = $sourceFiles -join "; "
            $missingSourceFiles = @($sourceFiles | Where-Object { -not (Test-Path (Join-Path $catalogRoot $_)) })
            $repdbFilesPresent = if ($missingSourceFiles.Count -eq 0) { "YES" } else { "NO" }
        }
        $mappingConfidence = "HIGH_EXACT_SLUG_OR_NAME"
    }
    elseif ($slugCandidates.Count -gt 1) {
        $mappingConfidence = "REVIEW_MULTIPLE_CANDIDATES"
    }

    if ($mediaRows.Count -eq 0) {
        $mediaRows = @([pscustomobject]@{
            mediaId = ""; mediaType = ""; originalName = ""; storageKey = ""
            rightsStatus = ""; sourceName = ""; sourceUrl = ""; licenseName = ""
            licenseUrl = ""; attribution = ""
        })
    }

    foreach ($media in $mediaRows) {
        $exportRows.Add([pscustomobject]@{
            GymCRMExerciseId = $first.exerciseId
            GymCRMExerciseName = $first.exerciseName
            RepDBSlug = $repdbSlug
            RepDBEnglishName = $repdbName
            RepDBSourceFilesInProject = $repdbSourceFiles
            RepDBFilesPresentInProject = $repdbFilesPresent
            MappingConfidence = $mappingConfidence
            ExerciseMediaId = $media.mediaId
            MediaType = $media.mediaType
            RuntimeOriginalFileName = $media.originalName
            DockerStorageKey = $media.storageKey
            RuntimeStorage = if ($media.storageKey) { "Docker named volume: exercise_media" } else { "" }
            RightsStatus = $media.rightsStatus
            SourceName = $media.sourceName
            SourcePageUrl = $media.sourceUrl
            LicenseName = $media.licenseName
            LicenseUrl = $media.licenseUrl
            Attribution = $media.attribution
        })
    }
}

$exportRows | Sort-Object GymCRMExerciseName, MediaType, RuntimeOriginalFileName |
    Export-Csv -LiteralPath $outputPath -NoTypeInformation -Encoding UTF8

$exerciseCount = $groups.Count
$mediaCount = @($records | Where-Object { -not [string]::IsNullOrWhiteSpace($_.mediaId) }).Count
$matchedCount = @($exportRows | Where-Object { $_.MappingConfidence -eq "HIGH_EXACT_SLUG_OR_NAME" } |
    Select-Object -ExpandProperty GymCRMExerciseId -Unique).Count
Write-Host "Đã tạo: $outputPath"
Write-Host "Exercise: $exerciseCount | ExerciseMedia: $mediaCount | CRM exercises mapped exactly: $matchedCount"
Write-Host "Không thay đổi PostgreSQL, Docker volume hoặc file ảnh."
