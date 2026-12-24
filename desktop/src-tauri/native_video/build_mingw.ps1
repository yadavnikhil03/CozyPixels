$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$outDir = Join-Path $here "build"
New-Item -ItemType Directory -Path $outDir -Force | Out-Null

$gpp = "C:\msys64\mingw64\bin\g++.exe"
if (-not (Test-Path $gpp)) {
    throw "MinGW g++.exe not found at $gpp"
}

& $gpp -std=c++17 -O2 -Wall -Wextra `
    -I"$here\include" `
    "$here\src\cozy_mf_player.cpp" `
    "$here\src\main_bench.cpp" `
    -o "$outDir\cozy_mf_bench.exe" `
    -lole32 -loleaut32 -luuid -lmfplat -lmfuuid -lmf -ld3d11 -ldxgi -lpsapi -lgdi32 -luser32

Write-Host "Built $outDir\cozy_mf_bench.exe"
