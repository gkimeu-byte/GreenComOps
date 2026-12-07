# SOP editing checks against the local server: only the Director can change SOPs; HTML is cleaned; versions are kept.
$base = "http://localhost:8099"
$pw = "LocalTestOnly-2026!"
function Login($email) {
  $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $p = Invoke-WebRequest "$base/login.php" -WebSession $s -UseBasicParsing
  $csrf = ([regex]'name="csrf" value="([^"]+)"').Match($p.Content).Groups[1].Value
  Invoke-WebRequest "$base/auth/emergency.php" -Method Post -Body @{csrf=$csrf; email=$email; password=$pw} -WebSession $s -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue | Out-Null
  $app = Invoke-WebRequest "$base/app/" -WebSession $s -UseBasicParsing
  $boot = ([regex]'window\.GC_BOOT = (\{.*?\});').Match($app.Content).Groups[1].Value | ConvertFrom-Json
  return @{ s = $s; boot = $boot }
}
function Get-Sop($L, $q) { (Invoke-WebRequest "$base/api/sop.php?$q" -WebSession $L.s -UseBasicParsing).Content | ConvertFrom-Json }
function Post-Sop($L, $q, $body, $csrf) {
  if (-not $csrf) { $csrf = $L.boot.csrf }
  try { $r = Invoke-WebRequest "$base/api/sop.php?$q" -Method Post -WebSession $L.s -UseBasicParsing -ContentType "application/json; charset=utf-8" -Headers @{"X-CSRF"=$csrf} -Body ([Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 10))); return @{ok=$true; code=$r.StatusCode; j=($r.Content | ConvertFrom-Json)} }
  catch { $c = $_.Exception.Response.StatusCode.value__; $msg = ''; try { $msg = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch {}; return @{ok=$false; code=$c; msg=$msg} }
}
$out = @()
$dir = Login "geoffrey@greencom.co.ke"; $jr = Login "joy@greencom.co.ke"; $bm = Login "gkimeu@greencom.co.ke"; $ceo = Login "twambua@greencom.co.ke"
$out += "roles: director=$($dir.boot.role) junior=$($jr.boot.role) bidmgr/sysadmin=$($bm.boot.role) ceo=$($ceo.boot.role)"

$g = Get-Sop $jr "action=get&doc=marketing"
$out += "junior reads Marketing SOP: v$($g.doc.version), $($g.doc.sections.Count) sections, canEdit=$($g.canEdit)"
$gd = Get-Sop $dir "action=get&doc=marketing"
$out += "director reads Marketing SOP: canEdit=$($gd.canEdit)"

$doc = $gd.doc
$doc.sections[0].title = "1. Introduction (edited by test)"
$doc.sections[1].html = '<p onclick="alert(1)" style="color:red">Clean me <script>alert(2)</script><a href="javascript:alert(3)">bad link</a> <a href="https://greencom.co.ke">good link</a></p><img src=x onerror=alert(4)><div class="box evil">Box</div>'
$body = @{ baseVersion = $doc.version; note = "Test edit"; doc = $doc }

foreach ($p in @(@("junior",$jr),@("bid manager + sysadmin",$bm),@("marketing manager",$ceo))) { $r = Post-Sop $p[1] "action=save&doc=marketing" $body; $out += "$($p[0]) saves SOP: " + $(if ($r.ok) {"ALLOWED (BAD)"} else {"refused $($r.code)"}) }
$r = Post-Sop $dir "action=save&doc=marketing" $body "wrong-token"; $out += "director with bad CSRF: " + $(if ($r.ok) {"ALLOWED (BAD)"} else {"refused $($r.code)"})
$r = Post-Sop $dir "action=save&doc=marketing" $body
$out += "director saves: " + $(if ($r.ok) {"OK -> version $($r.j.doc.version)"} else {"FAILED $($r.code) $($r.msg)"})
$h1 = $r.j.doc.sections[1].html
$out += "cleaned html: $h1"
$out += "script/onclick/javascript:/img removed: $(-not ($h1 -match 'script|onclick|javascript:|<img|style=|evil'))"
$r2 = Post-Sop $dir "action=save&doc=marketing" $body
$out += "director saves again from stale version: " + $(if ($r2.ok) {"ALLOWED (BAD)"} else {"refused $($r2.code) (conflict)"})

try { Invoke-WebRequest "$base/api/write.php" -Method Post -WebSession $dir.s -UseBasicParsing -ContentType "application/json" -Headers @{"X-CSRF"=$dir.boot.csrf} -Body '{"op":"set","path":"sops/marketing","data":{"title":"x"}}' | Out-Null; $out += "generic write API to sops: ALLOWED (BAD)" } catch { $out += "generic write API to sops: refused $($_.Exception.Response.StatusCode.value__)" }
$sy = (Invoke-WebRequest "$base/api/sync.php?since=0" -WebSession $jr.s -UseBasicParsing).Content | ConvertFrom-Json
$out += "sops/sophist leaked through sync: $([bool]($sy.changes | Where-Object { $_.c -in 'sops','sophist' }))"

$pub = (Invoke-WebRequest "$base/sop/?doc=marketing" -WebSession $jr.s -UseBasicParsing).Content
$out += "SOP page shows edit: $($pub -match 'edited by test') | revision line: $($pub -match 'Revision 2') | Edit link for junior: $($pub -match 'Edit this SOP')"
$pubD = (Invoke-WebRequest "$base/sop/?doc=marketing" -WebSession $dir.s -UseBasicParsing).Content
$out += "Edit link for director: $($pubD -match 'Edit this SOP')"

try { Get-Sop $ceo "action=history&doc=marketing" | Out-Null; $out += "marketing manager sees history: ALLOWED (BAD)" } catch { $out += "marketing manager sees history: refused $($_.Exception.Response.StatusCode.value__)" }
try { Get-Sop $jr "action=history&doc=marketing" | Out-Null; $out += "junior sees history: ALLOWED (BAD)" } catch { $out += "junior sees history: refused $($_.Exception.Response.StatusCode.value__)" }
$r = Post-Sop $dir "action=restore&doc=marketing" @{version=1}; $out += "director restores v1: version $($r.j.doc.version), first heading '$($r.j.doc.sections[0].title)'"
$r = Post-Sop $jr "action=reset&doc=marketing" @{}; $out += "junior resets: " + $(if ($r.ok) {"ALLOWED (BAD)"} else {"refused $($r.code)"})
$hj = Get-Sop $dir "action=history&doc=marketing"; $out += "history now: " + (($hj.history | ForEach-Object { "v$($_.version) $($_.note)" }) -join ' | ')
$out
