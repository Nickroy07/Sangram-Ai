# Run only on the approved Windows signing host. Never publishes.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$PreviousVersion)
$ErrorActionPreference = 'Stop'
if ($env:SANGRAM_APPROVED_SIGNING -ne 'yes' -or !$env:CSC_LINK -or !$env:CSC_KEY_PASSWORD -or
    $env:SANGRAM_CERT_THUMBPRINT -notmatch '^[a-fA-F0-9]{40}$' -or !$env:SANGRAM_UPDATE_KEY_FILE) {
  throw 'Release signing is locked. Approved signing credentials and a pinned update key are required.'
}
if ($PreviousVersion -notmatch '^\d{1,5}\.\d{1,5}\.\d{1,5}$') { throw 'Invalid prior release version' }
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  if ([version]$version -le [version]$PreviousVersion) { throw 'Version must increase' }
  $changes = git status --porcelain
  if ($LASTEXITCODE -or $changes) { throw 'A clean release checkout is required' }
  node scripts/sign-update.cjs --check
  if ($LASTEXITCODE) { throw 'Update signing preflight failed' }
  npm.cmd run build
  if ($LASTEXITCODE) { throw 'Build failed' }
  & .\node_modules\.bin\electron-builder.cmd --win nsis --x64 --publish never --config.forceCodeSigning=true
  if ($LASTEXITCODE) { throw 'Signing failed' }
  $setup = "release\Sangram-AI-Setup-v$version-win-x64.exe"
  foreach ($file in @('release\win-unpacked\Sangram AI.exe', $setup)) {
    $auth = Get-AuthenticodeSignature -LiteralPath $file
    if ($auth.Status -ne 'Valid' -or $auth.SignerCertificate.Thumbprint -ne $env:SANGRAM_CERT_THUMBPRINT -or !$auth.TimeStamperCertificate) {
      throw 'Untrusted, unexpected or untimestamped signature'
    }
  }
  node scripts/manifest.cjs
  if ($LASTEXITCODE) { throw 'Manifest generation failed' }
  node scripts/sign-update.cjs $PreviousVersion
  if ($LASTEXITCODE) { throw 'Update verification failed. Quarantine these artifacts.' }
} finally { Pop-Location }
