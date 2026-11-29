# Zip the repository (including .git) for the PA#3 submission.
# Usage (from the repository root): powershell -File scripts/package-pa3.ps1 -Total 75
param([Parameter(Mandatory = $true)][int]$Total)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\', '/')
$name = "23120225-23120226-23120229_$Total"
$zipPath = Join-Path (Split-Path $root -Parent) "$name.zip"

$report = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'SELF_ASSESSMENT_REPORT.md')
$m = [regex]::Match($report, '\*\*Total\*\*\s*\|\s*\*\*100\*\*\s*\|\s*\*\*(\d+)\*\*')
if (-not $m.Success) { throw 'No total row in SELF_ASSESSMENT_REPORT.md' }
if ([int]$m.Groups[1].Value -ne $Total) { throw "Report total $($m.Groups[1].Value) differs from -Total $Total" }
foreach ($f in 'PA3.md', 'AI-LOG.md', 'SELF_ASSESSMENT_REPORT.md', '.git/HEAD') {
  if (-not (Test-Path (Join-Path $root $f))) { throw "Missing $f" }
}

$files = Get-ChildItem -LiteralPath $root -Force -Recurse -File | Where-Object {
  $rel = $_.FullName.Substring($root.Length).TrimStart('\', '/').Replace('\', '/')
  -not ($rel -match '^(node_modules|data|test-results|playwright-report)/' -or $rel -match '(^|/)\.env$')
}
if (Test-Path $zipPath) { Remove-Item $zipPath -Confirm:$false }
$zip = [IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($root.Length).TrimStart('\', '/').Replace('\', '/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, 'Optimal')
  }
} finally { $zip.Dispose() }
"Wrote $zipPath ($($files.Count) files, .env and node_modules excluded)"
