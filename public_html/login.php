<?php
declare(strict_types=1);
require __DIR__ . '/_gc/bootstrap.php';
require __DIR__ . '/_gc/public.php';
if (!installed() && is_dir(__DIR__ . '/install')) { header('Location: install/'); exit; }
start_session();
if (current_user()) { header('Location: ' . rel('app/')); exit; }
$b = h(rel(''));
$m365 = cfg('microsoft.client_id', '') !== '' && cfg('microsoft.tenant_id', '') !== '';
$admin = ($_GET['mode'] ?? '') === 'admin' || !$m365;
$domain = (string)((array)cfg('allowed_domains', ['greencom.co.ke']))[0];
$errors = [
    'unregistered' => 'Your Microsoft 365 account is not registered in the system yet. Ask the system administrator to add you with your role.',
    'inactive' => 'Your access has been switched off. Contact the system administrator.',
    'domain' => "Only Green Com accounts ending in @$domain can sign in.",
    'tenant' => 'That account does not belong to the Green Com Microsoft 365 organisation.',
    'denied' => 'Microsoft sign-in was cancelled or refused. Try again.',
    'state' => 'The sign-in link expired. Start again.',
    'token' => 'Microsoft sign-in could not be completed. Try again, and tell the administrator if it keeps happening.',
    'm365_off' => 'Microsoft 365 sign-in is not set up yet. Administrators can use emergency access below.',
    'badpw' => 'That email and password do not match an administrator account.',
    'locked' => 'Too many attempts. Wait 15 minutes and try again.',
];
$err = $errors[$_GET['err'] ?? ''] ?? '';
$ms = '<svg width="22" height="22" viewBox="0 0 23 23" aria-hidden="true"><path fill="#f35325" d="M1 1h10v10H1z"/><path fill="#81bc06" d="M12 1h10v10H12z"/><path fill="#05a6f0" d="M1 12h10v10H1z"/><path fill="#ffba08" d="M12 12h10v10H12z"/></svg>';
$fi = function (string $p): string { return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' . $p . '"/></svg>'; };
public_head('Sign in · Green Com Control Centre', 'Green Com staff sign in with their company Microsoft 365 account.', 'auth');
?>
<div class="split">
  <aside class="left">
    <a href="<?= $b ?>"><img class="lg" src="<?= $b ?>assets/logo-white.png" alt="Green Com Enterprise Solutions Limited" width="1368" height="223"></a>
    <p class="lg-sub">Marketing &amp; Bids Control Centre</p>
    <div class="mid">
      <span class="eyebrow">Your work, in one place</span>
      <h1>Every tender, visit and approval in one place.</h1>
      <div class="feat"><span class="fi"><?= $fi('M9 4h6v3H9zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12h6M9 16h4') ?></span><div><b>Follow every bid</b><span>Deadlines, checklists and sign-offs from first lead to signed contract.</span></div></div>
      <div class="feat"><span class="fi"><?= $fi('M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z') ?></span><div><b>Prove every client visit</b><span>GPS-verified meetings, minutes and reviews that stand up to audit.</span></div></div>
      <div class="feat"><span class="fi"><?= $fi('M20 6L9 17l-5-5') ?></span><div><b>See only your work</b><span>Your queue, your tenders and your own statement, matched to your role.</span></div></div>
    </div>
  </aside>
  <main class="right">
    <div class="authcard">
      <a class="back" href="<?= $b ?>">&#8592; Back to home</a>
      <h2>Sign In</h2>
      <p class="lead">Welcome back. Use your Green Com Microsoft 365 account, the same email and password you use for Outlook and Teams.</p>
      <?php if (isset($_GET['bye'])): ?><div class="alert-ok">You have signed out.</div><?php endif; ?>
      <?php if (isset($_GET['expired'])): ?><div class="alert-e">Your session ended. Sign in again to continue.</div><?php endif; ?>
      <?php if ($err): ?><div class="alert-e" role="alert"><?= h($err) ?></div><?php endif; ?>
      <?php if ($m365): ?>
        <a class="msbtn" href="<?= $b ?>auth/microsoft.php"><?= $ms ?> Sign in with Microsoft <span aria-hidden="true">&#8594;</span></a>
        <div class="note"><?= $fi('M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4') ?><span>Only <b>@<?= h($domain) ?></b> staff accounts registered by the administrator can sign in. Every sign-in is recorded.</span></div>
      <?php endif; ?>
      <?php if (cfg('emergency_login', true)): ?>
        <?php if ($m365): ?><details<?= $admin ? ' open' : '' ?>><summary>Administrator emergency access</summary><?php endif; ?>
        <form method="post" action="<?= $b ?>auth/emergency.php" autocomplete="on">
          <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
          <label for="em">Administrator email</label><input id="em" name="email" type="email" required placeholder="you@<?= h($domain) ?>" autocomplete="username">
          <label for="pw">Emergency password</label><input id="pw" name="password" type="password" required autocomplete="current-password" placeholder="Your emergency password">
          <button class="msbtn" type="submit" style="margin-top:22px;background:linear-gradient(180deg,#2b8a5c,#1e6041);color:#fff">Sign in as administrator</button>
        </form>
        <?php if ($m365): ?></details><?php endif; ?>
      <?php endif; ?>
      <hr>
      <p class="bottom">New to the Control Centre? <a href="<?= $b ?>sop/?doc=marketing">Read the SOPs</a> and ask the system administrator to add your account.</p>
    </div>
  </main>
</div>
<?php echo '</body></html>';
