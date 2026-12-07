# End-to-end checks against the local server (http://localhost:8099). Signs in as different roles and checks what the server lets through.
$base = "http://localhost:8099"
$pw = "LocalTestOnly-2026!"
function Login($email) {
  $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $p = Invoke-WebRequest "$base/login.php" -WebSession $s -UseBasicParsing
  $csrf = ([regex]'name="csrf" value="([^"]+)"').Match($p.Content).Groups[1].Value
  $r = Invoke-WebRequest "$base/auth/emergency.php" -Method Post -Body @{csrf=$csrf; email=$email; password=$pw} -WebSession $s -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue
  $app = Invoke-WebRequest "$base/app/" -WebSession $s -UseBasicParsing
  $boot = ([regex]'window\.GC_BOOT = (\{.*?\});').Match($app.Content).Groups[1].Value | ConvertFrom-Json
  return @{ s = $s; boot = $boot }
}
function Sync($L) { (Invoke-WebRequest "$base/api/sync.php?since=0" -WebSession $L.s -UseBasicParsing).Content | ConvertFrom-Json }
function Write-Doc($L, $op, $path, $data) {
  try { $r = Invoke-WebRequest "$base/api/write.php" -Method Post -WebSession $L.s -UseBasicParsing -ContentType "application/json" -Headers @{"X-CSRF"=$L.boot.csrf} -Body (@{op=$op; path=$path; data=$data} | ConvertTo-Json -Depth 8); return "OK " + $r.StatusCode }
  catch { return "REFUSED " + $_.Exception.Response.StatusCode.value__ }
}
$out = @()
# public pages
foreach ($p in "/", "/login.php", "/sop/?doc=bidding", "/sop/?doc=marketing", "/download/", "/manifest.webmanifest", "/sw.js") { $r = Invoke-WebRequest "$base$p" -UseBasicParsing; $out += "page $p -> $($r.StatusCode) $([math]::Round($r.Content.Length/1024))KB" }
try { Invoke-WebRequest "$base/app/" -UseBasicParsing -MaximumRedirection 0 -ErrorAction Stop | Out-Null; $out += "app without login -> served (BAD)" } catch { $out += "app without login -> redirected to sign-in (good)" }
try { Invoke-WebRequest "$base/api/sync.php" -UseBasicParsing -ErrorAction Stop | Out-Null; $out += "api without login -> served (BAD)" } catch { $out += "api without login -> $($_.Exception.Response.StatusCode.value__) (good)" }
$sopPublic = (Invoke-WebRequest "$base/sop/?doc=bidding" -UseBasicParsing).Content -match 'SOP-07'
$out += "full Bidding SOP visible without sign-in: $sopPublic"

$dir = Login "geoffrey@greencom.co.ke"; $jr = Login "joy@greencom.co.ke"; $mo = Login "mo@greencom.co.ke"; $fin = Login "fay@greencom.co.ke"
$out += "boot director: role=$($dir.boot.role) money=$($dir.boot.money) | junior: role=$($jr.boot.role) money=$($jr.boot.money)"
foreach ($pair in @(@("Director",$dir),@("Junior",$jr),@("MktOfficer",$mo),@("Finance",$fin))) {
  $j = Sync $pair[1]; $g = $j.changes | Group-Object c | ForEach-Object { "$($_.Name)=$($_.Count)" }
  $cfg = ($j.changes | Where-Object { $_.c -eq 'config' }).data
  $out += "$($pair[0]) sees: $($g -join ' ') | commRate in config: $([bool]($cfg.PSObject.Properties.Name -contains 'commRate')) | staff in roster: $($cfg.staff.Count)"
}
$out += "junior writes deal: " + (Write-Doc $jr "update" "deals/D-001" @{value=1})
$out += "junior writes secure: " + (Write-Doc $jr "set" "secure/commission" @{commRate=0.5})
$out += "junior writes director's signoff: " + (Write-Doc $jr "set" "signoffs/u2" @{"dec:T-001"=@{v="Bid"}})
$out += "junior writes own signoff: " + (Write-Doc $jr "set" "signoffs/$($jr.boot.id)" @{"mtg:M-0001"=@{v="Approved"; at="2000-01-01"}})
$out += "junior updates tender: " + (Write-Doc $jr "update" "tenders/T-002" @{nextAction="Call the client"})
$out += "director sets a bid price on T-002: " + (Write-Doc $dir "update" "tenders/T-002" @{bid=@{price=5000000}})
$j = Sync $jr; $t2 = ($j.changes | Where-Object { $_.c -eq 'tenders' -and $_.id -eq 'T-002' }).data
$out += "junior sees T-002 price: $([bool]$t2.bid.price) | nextAction kept: $($t2.nextAction)"
$out += "junior overwrites T-002 bid without price: " + (Write-Doc $jr "update" "tenders/T-002" @{bid=@{owner="Joy"}})
$j = Sync $dir; $t2 = ($j.changes | Where-Object { $_.c -eq 'tenders' -and $_.id -eq 'T-002' }).data
$out += "price still there for director after junior edit: $($t2.bid.price)"
$sig = ((Sync $jr).changes | Where-Object { $_.c -eq 'signoffs' -and $_.id -eq $jr.boot.id }).data
$out += "junior signoff 'at' forced to server time: $($sig.'mtg:M-0001'.at)"
$out += "finance writes invoice: " + (Write-Doc $fin "set" "invoices/I-TEST" @{deal="D-001"; amount=100})
$out += "bad CSRF: " + $(try { Invoke-WebRequest "$base/api/write.php" -Method Post -WebSession $jr.s -UseBasicParsing -ContentType "application/json" -Headers @{"X-CSRF"="nope"} -Body '{"op":"set","path":"tenders/T-999","data":{}}' | Out-Null; "accepted (BAD)" } catch { "refused $($_.Exception.Response.StatusCode.value__)" })
$a = Invoke-WebRequest "$base/api/admin.php?action=audit" -WebSession $dir.s -UseBasicParsing | ConvertFrom-Json
$out += "audit entries: $($a.rows.Count); last: " + (($a.rows | Select-Object -First 4 | ForEach-Object { "$($_.action) $($_.coll)/$($_.doc_id) by $($_.name)" }) -join ' | ')
$out
