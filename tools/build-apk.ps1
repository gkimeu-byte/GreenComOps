<#
  Builds the Green Com Android app (Trusted Web Activity) for the live web address.
  Usage:  .\build-apk.ps1 -Url https://ops.greencom.co.ke/ [-VersionCode 1] [-VersionName 1.0]
  Output: public_html\download\GreenCom-<version>.apk  and  public_html\.well-known\assetlinks.json
  The signing key (android\keystore) is created on the first run. BACK IT UP: every future update must use it.
#>
param([Parameter(Mandatory = $true)][string]$Url, [int]$VersionCode = 1, [string]$VersionName = "1.0")
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$android = Join-Path $root "android"
$jbr = "C:\Program Files\Android\Android Studio\jbr"
$keytool = Join-Path $jbr "bin\keytool.exe"
$gradle = Get-ChildItem "$env:USERPROFILE\.gradle\wrapper\dists" -Recurse -Filter gradle.bat -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match 'gradle-9' } | Select-Object -First 1
if (-not (Test-Path $keytool)) { throw "Android Studio JBR not found at $jbr" }
if (-not $gradle) { throw "Gradle 9 not found in $env:USERPROFILE\.gradle\wrapper\dists" }

$u = [Uri]$Url
if ($u.Scheme -ne "https") { throw "The app needs an https:// address" }
$hostName = $u.Host
$base = $u.AbsolutePath; if (-not $base.EndsWith("/")) { $base += "/" }

# 1. Signing key (created once)
$ksDir = Join-Path $android "keystore"; $ksFile = Join-Path $ksDir "greencom-ops-release.jks"; $props = Join-Path $ksDir "keystore.properties"
if (-not (Test-Path $ksFile)) {
  New-Item -ItemType Directory -Force $ksDir | Out-Null
  $pw = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 28 | ForEach-Object { [char]$_ })
  & $keytool -genkeypair -v -keystore $ksFile -alias greencom -keyalg RSA -keysize 2048 -validity 10000 -storepass $pw -keypass $pw -dname "CN=Green Com Enterprise Solutions Limited, O=Green Com Enterprise Solutions Limited, L=Nairobi, C=KE" | Out-Null
  @("storeFile=../keystore/greencom-ops-release.jks", "storePassword=$pw", "keyAlias=greencom", "keyPassword=$pw") | Set-Content -Encoding ascii $props
  Write-Host "Created signing key: $ksFile  (BACK UP the keystore folder)"
}
$kp = @{}; Get-Content $props | ForEach-Object { if ($_ -match '^(\w+)=(.*)$') { $kp[$matches[1]] = $matches[2] } }

# 2. Strings, splash and launcher icons
$res = Join-Path $android "app\src\main\res"
@"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Green Com</string>
    <string name="asset_statements" translatable="false">
        [{ \"relation\": [\"delegate_permission/common.handle_all_urls\"],
           \"target\": { \"namespace\": \"web\", \"site\": \"https://$hostName\" } }]
    </string>
</resources>
"@ | ForEach-Object { [IO.File]::WriteAllText((Join-Path $res "values\strings.xml"), $_, [Text.UTF8Encoding]::new($false)) }
Copy-Item (Join-Path $root "public_html\assets\logo-white.png") (Join-Path $res "drawable-nodpi\splash_logo.png") -Force
Add-Type -AssemblyName System.Drawing
$logo = New-Object System.Drawing.Bitmap (Join-Path $root "public_html\assets\logo.png")
$mark = $logo.Clone((New-Object System.Drawing.Rectangle 0, 0, 222, 223), $logo.PixelFormat)
foreach ($p in @(@("mdpi", 48), @("hdpi", 72), @("xhdpi", 96), @("xxhdpi", 144), @("xxxhdpi", 192))) {
  $s = $p[1]; $bmp = New-Object System.Drawing.Bitmap $s, $s; $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.Clear([System.Drawing.Color]::Transparent)
  $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)), 0, 0, $s - 1, $s - 1)
  $w = [int]($s * 0.62); $g.DrawImage($mark, [int](($s - $w) / 2), [int](($s - $w) / 2), $w, $w); $g.Dispose()
  $bmp.Save((Join-Path $res "mipmap-$($p[0])\ic_launcher.png"), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
$mark.Dispose(); $logo.Dispose()

# 3. Build
$env:JAVA_HOME = $jbr
Push-Location $android
try { & $gradle.FullName assembleRelease "-PgcHost=$hostName" "-PgcBase=$base" "-PgcVersionCode=$VersionCode" "-PgcVersionName=$VersionName" --no-daemon -q; if ($LASTEXITCODE -ne 0) { throw "Gradle build failed" } } finally { Pop-Location }
$apk = Join-Path $android "app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apk)) { throw "APK not produced" }

# 4. Publish the APK and the site ownership file
$dl = Join-Path $root "public_html\download"; Get-ChildItem $dl -Filter *.apk -ErrorAction SilentlyContinue | Remove-Item -Force -Confirm:$false
$name = "GreenCom-v$VersionName.apk"; Copy-Item $apk (Join-Path $dl $name) -Force
$fp = (& $keytool -list -v -keystore $ksFile -alias greencom -storepass $kp['storePassword'] | Select-String 'SHA256:').ToString().Split('SHA256:')[-1].Trim()
$wk = Join-Path $root "public_html\.well-known"; New-Item -ItemType Directory -Force $wk | Out-Null
@"
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": { "namespace": "android_app", "package_name": "ke.co.greencom.ops", "sha256_cert_fingerprints": ["$fp"] }
}]
"@ | ForEach-Object { [IO.File]::WriteAllText((Join-Path $wk "assetlinks.json"), $_, [Text.UTF8Encoding]::new($false)) }
Write-Host "APK: $dl\$name  ($([math]::Round((Get-Item (Join-Path $dl $name)).Length/1MB,1)) MB) for https://$hostName$base"
Write-Host "assetlinks.json written. It must be served at https://$hostName/.well-known/assetlinks.json"
