param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$')]
  [string]$Server,

  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')]
  [string]$Domain,

  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')]
  [string]$AdminEmail,

  [int]$SshPort = 22,
  [switch]$Multicast
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$repoParent = Split-Path -Parent $repoRoot
$repoName = Split-Path -Leaf $repoRoot
$archive = Join-Path ([System.IO.Path]::GetTempPath()) "tayo-iptv-$([Guid]::NewGuid().ToString('N')).tar.gz"
$remoteArchive = "/tmp/tayo-iptv-$([Guid]::NewGuid().ToString('N')).tar.gz"

try {
  Write-Host 'Packaging TAYO without local dependencies...'
  & tar -czf $archive `
    "--exclude=$repoName/node_modules" `
    "--exclude=$repoName/apps/api/dist" `
    "--exclude=$repoName/apps/worker/dist" `
    "--exclude=$repoName/apps/web/dist" `
    "--exclude=$repoName/apps/player/dist" `
    "--exclude=$repoName/.env" `
    -C $repoParent $repoName
  if ($LASTEXITCODE -ne 0) { throw 'Failed to package the project.' }

  Write-Host "Uploading to $Server..."
  & scp -P $SshPort $archive "${Server}:$remoteArchive"
  if ($LASTEXITCODE -ne 0) { throw 'SCP upload failed.' }

  $multicastValue = if ($Multicast) { 'true' } else { 'false' }
  $remoteCommand = @"
sudo mkdir -p /opt/tayo && \
sudo tar -xzf '$remoteArchive' -C /opt/tayo && \
sudo env DOMAIN='$Domain' ADMIN_EMAIL='$AdminEmail' MULTICAST='$multicastValue' \
  bash '/opt/tayo/$repoName/scripts/install-server.sh'; \
status=`$?; rm -f '$remoteArchive'; exit `$status
"@

  Write-Host 'Starting one-time server installation...'
  & ssh -t -p $SshPort $Server $remoteCommand
  if ($LASTEXITCODE -ne 0) { throw 'Remote installation failed.' }
}
finally {
  if (Test-Path -LiteralPath $archive) {
    Remove-Item -LiteralPath $archive -Force
  }
}
