$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$node = 'D:\AI\Codex\Fomo\.tools\node-v24.22.3-win-x64\node.exe'
$electron = 'D:\AI\Codex\Fomo-dev-runtime\electron.exe'
try {
  if (!(Test-Path -LiteralPath $node)) { throw "Node runtime not found: $node" }
  if (!(Test-Path -LiteralPath $electron)) { throw "Electron runtime not found: $electron" }
  Set-Location -LiteralPath $project
  & $node 'scripts/build-icons.cjs'
  if ($LASTEXITCODE -ne 0) { throw 'Icon build failed.' }
  & $node 'scripts/build-editor.cjs'
  if ($LASTEXITCODE -ne 0) { throw 'Editor build failed.' }
  $process = Start-Process -FilePath $electron -ArgumentList ('"' + $project + '"'), '--fomo-dev-preview' -WorkingDirectory $project -PassThru
  if ($process.WaitForExit(6000) -and $process.ExitCode -ne 0) {
    throw ('Fomo development preview exited with code 0x{0:X8}.' -f ($process.ExitCode -band 0xffffffff))
  }
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Fomo development preview', 'OK', 'Error') | Out-Null
  exit 1
}
