# Run in PowerShell 7. Preview never creates a tag or contacts the deployment.
param([switch]$Preview)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
function Invoke-CheckedGit {
    $result = & git -C $root @args
    if ($LASTEXITCODE) { throw 'Git command failed' }
    $result
}
$sha = Invoke-CheckedGit rev-parse HEAD
if (Invoke-CheckedGit status --porcelain) { throw 'Commit the intended files first.' }
Invoke-CheckedGit check-ignore --quiet ACCESS.md
$access = Get-Item -LiteralPath (Join-Path $root 'ACCESS.md')
if ($access.Length -eq 0 -or $access.LinkType) { throw 'Expected a private regular ACCESS.md' }
$report = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $root 'SELF_ASSESSMENT_REPORT.md')
$rows = [regex]::Matches($report, '(?m)^\|\s*([1-6])\s*\|[^|]+\|\s*(\d+)\s*\|\s*(\d+)\s*\|[^\r\n|]+\|')
if ($rows.Count -ne 6) { throw 'Expected six scored rows with evidence.' }
$maxima = 10,20,20,20,20,10
$total = 0
for ($i = 0; $i -lt 6; $i++) {
    $g = $rows[$i].Groups
    $points = [int]$g[3].Value
    if ([int]$g[1].Value -ne ($i+1) -or [int]$g[2].Value -ne $maxima[$i] -or $points -gt $maxima[$i]) { throw 'Invalid rubric row' }
    $total += $points
}
if ($report -notmatch '(?m)^\|[^|]*\|\s*(?:\*\*)?Total(?:\*\*)?\s*\|\s*(?:\*\*)?100(?:\*\*)?\s*\|\s*\*\*(\d+)\*\*' -or [int]$Matches[1] -ne $total) {
    throw 'Report total does not match the six rows.'
}
$ref = Invoke-CheckedGit branch --show-current
$name = "23120225-23120226-23120229_$total.zip"
if ($Preview) {
    $name = 'PREVIEW-' + $sha.Substring(0,8) + '-' + $name
} else {
    $ref = 'pa5'
    if ((Invoke-CheckedGit rev-parse 'refs/tags/pa5^{commit}') -ne $sha) { throw 'HEAD differs from pa5' }
    $guide = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $root 'PA5.md')
    if ($guide -notmatch '\[Walkthrough recording\]\(https://[^)]+\)' -or $report -match 'provisional') {
        throw 'Finalize the report and add the recording link before packaging.'
    }
    & node --env-file=.env.marking (Join-Path $PSScriptRoot 'verify-pa5.mjs')
    if ($LASTEXITCODE) { throw 'Public verification failed' }
}
$out = Join-Path $env:LOCALAPPDATA 'LeeTKOB-PA5'
New-Item -ItemType Directory -Path $out -Force | Out-Null
if ((Get-Item -LiteralPath $out).LinkType) { throw 'Use a regular output directory.' }
$zip = Join-Path $out $name
if (Test-Path -LiteralPath $zip) { throw 'Archive already exists. Keep or rename it first.' }
$stage = Join-Path $out ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $stage | Out-Null
$stage = (Resolve-Path -LiteralPath $stage).Path
if ((Split-Path $stage -Parent) -ne (Resolve-Path $out).Path) { throw 'Unexpected staging path' }
try {
    Invoke-CheckedGit clone -q --no-local --single-branch --branch $ref -- $root $stage
    Invoke-CheckedGit -C $stage remote set-url origin 'https://github.com/datkrb/LeeTKOB.git'
    if ((Invoke-CheckedGit -C $stage rev-parse HEAD) -ne $sha) { throw 'Wrong checkout' }
    if (!$Preview -and (Invoke-CheckedGit -C $stage rev-parse 'refs/tags/pa5^{commit}') -ne $sha) { throw 'Missing release tag' }
    # A single-branch clone may leave a dangling remote HEAD when main was not fetched.
    Invoke-CheckedGit -C $stage remote set-head origin --delete
    Invoke-CheckedGit -C $stage fsck --no-dangling
    Copy-Item -LiteralPath $access.FullName -Destination (Join-Path $stage 'ACCESS.md')
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip)
    $archive = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
        $entries = $archive.Entries.FullName
        foreach ($required in '.git/HEAD','.git/index','PA5.md','load/RESULT.md','ACCESS.md','AI-LOG.md','SELF_ASSESSMENT_REPORT.md') {
            if ($entries -notcontains $required) { throw "Missing $required" }
        }
        if ($entries -match '(^|/)(\.env(?!\.example$)|node_modules/|data/|marking\.env$|.*\.(pem|key|sqlite|db)$)') { throw 'Unexpected private file' }
        if ($archive.GetEntry('ACCESS.md').Length -ne $access.Length) { throw 'Incomplete access sheet' }
    } finally { $archive.Dispose() }
    Write-Output "Verified $zip at $sha"
} finally {
    if ((Split-Path $stage -Parent) -eq (Resolve-Path $out).Path -and (Split-Path $stage -Leaf) -match '^[0-9a-f-]{36}$') {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
