$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$esbuild = Join-Path $root 'node_modules\@esbuild\win32-x64\esbuild.exe'
if (-not (Test-Path $esbuild)) { throw "esbuild binary not found at $esbuild" }

New-Item -ItemType Directory -Force -Path (Join-Path $root '.build') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $root 'assets') | Out-Null

& $esbuild 'src/client/entry.jsx' `
  '--bundle' `
  '--format=cjs' `
  '--platform=browser' `
  '--target=chrome110' `
  '--outfile=.build/client.cjs' `
  '--external:react' `
  '--jsx=transform' `
  '--jsx-factory=h' `
  '--jsx-fragment=Fragment' `
  '--minify' `
  '--log-level=warning'
if ($LASTEXITCODE -ne 0) { throw "esbuild failed with exit code $LASTEXITCODE" }

node tools/wrap.mjs
if ($LASTEXITCODE -ne 0) { throw "client wrapper failed with exit code $LASTEXITCODE" }

Copy-Item 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs' 'assets/pdf.worker.min.mjs' -Force
Write-Output 'build complete'
