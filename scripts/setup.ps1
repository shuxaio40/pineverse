param([switch]$SkipAdmin)
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
function Run-Npm {
  & npm.cmd @args
  if ($LASTEXITCODE -ne 0) { throw "npm 操作失败，退出码 $LASTEXITCODE" }
}
try {
  Run-Npm run setup
  Run-Npm run db
  Run-Npm run build
  if (-not $SkipAdmin) {
    $secret = Read-Host '设置管理员密码（14 至 256 字符）' -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try {
      $env:PINEVERSE_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
      Run-Npm run admin
    } finally {
      Remove-Item Env:PINEVERSE_ADMIN_PASSWORD -ErrorAction SilentlyContinue
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    }
  }
} finally { Pop-Location }
