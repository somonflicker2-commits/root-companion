$ErrorActionPreference = "Stop"

Write-Host "=== [VG-01] TypeScript Strict Check ==="
npx.cmd tsc --noEmit
if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed" }

Write-Host "=== [VG-02] Coding Standards & Hygiene Audit (CS-01..CS-07) ==="
$files = Get-ChildItem -Path "src", "tests" -Recurse -Include *.ts, *.tsx -File
$forbiddenPatterns = @(
  @{ Name = "ts-ignore"; Regex = "@ts-ignore|@ts-expect-error|@ts-nocheck" },
  @{ Name = "any-type"; Regex = "(:\s*any\b|\bas\s+any\b|\bas\s+unknown\s+as\b)" },
  @{ Name = "linter-suppress"; Regex = "eslint-disable|oxlint-disable" },
  @{ Name = "empty-catch"; Regex = "catch\s*(\([^)]*\))?\s*\{\s*\}" },
  @{ Name = "local-path-leak"; Regex = "C:\\Users\\|/Users/[a-zA-Z0-9_-]+/" },
  @{ Name = "external-hotlink"; Regex = "therootdatabase\.com|cdn\.shopify\.com" }
)

foreach ($f in $files) {
  $raw = Get-Content -Path $f.FullName -Raw
  $lines = Get-Content -Path $f.FullName
  $prodSloc = ($lines | Where-Object {
    $t = $_.Trim()
    $t.Length -gt 0 -and -not $t.StartsWith("//") -and -not $t.StartsWith("/*") -and -not $t.StartsWith("*")
  }).Count

  if ($prodSloc -gt 1200) {
    throw "CS-01 FAIL: $($f.FullName) exceeds 1200 prod SLOC ($prodSloc)"
  }
  if ($prodSloc -gt 800) {
    Write-Warning "CS-01 WARN: $($f.Name) has $prodSloc prod SLOC (> 800)"
  }

  foreach ($pat in $forbiddenPatterns) {
    if ($raw -match $pat.Regex) {
      throw "CS-03/04/07 FAIL ($($pat.Name)) in $($f.Name)"
    }
  }
}

Write-Host "=== [VG-03] Unit & Integration Test Suite ==="
npx.cmd vitest run
if ($LASTEXITCODE -ne 0) { throw "Vitest suite failed" }

Write-Host "=== [VG-04] Production Client Build ==="
npx.cmd vite build
if ($LASTEXITCODE -ne 0) { throw "Vite production build failed" }

Write-Host "VERIFIED"
