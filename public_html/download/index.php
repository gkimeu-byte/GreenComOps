<?php
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/public.php';
$b = h(rel(''));
$apks = glob(__DIR__ . '/*.apk') ?: [];
usort($apks, fn($a, $c) => filemtime($c) <=> filemtime($a));
$apk = $apks[0] ?? null;
public_head('Android app · Green Com Control Centre', 'Download the Green Com Control Centre app for Android phones.', 'home');
public_nav(true);
?>
<main class="dl"><div class="wrap appband">
  <div>
    <span class="eyebrow">Mobile app</span>
    <h1 style="font-weight:300;font-size:clamp(34px,5vw,56px);text-transform:uppercase;line-height:1.05;margin:14px 0 18px">Green Com on <span style="color:var(--mint)">your phone</span></h1>
    <p style="color:var(--muted);max-width:560px">The app opens the Control Centre full screen, signs you in with your company Microsoft 365 account and always shows the latest version of the system. Changes made in the office appear on your phone immediately.</p>
    <?php if ($apk): ?>
      <p style="margin:26px 0 8px"><a class="btn mint" href="<?= h(basename($apk)) ?>" download>Download for Android <span class="arr">&#8595;</span></a></p>
      <p class="small"><?= h(basename($apk)) ?> · <?= number_format(filesize($apk) / 1048576, 1) ?> MB · updated <?= date('j M Y', filemtime($apk)) ?></p>
    <?php else: ?>
      <div class="card" style="margin:24px 0"><h3 style="margin-top:0">The Android app is being prepared</h3><p>The administrator publishes the installer here once the system is live on its final address. Until then, use the steps below to add the Control Centre to your home screen.</p></div>
    <?php endif; ?>
    <h2 style="font-weight:400;font-size:22px;margin-top:34px">Install on Android</h2>
    <ol class="steps"><li><b>Download</b> the app with the button above, on your phone.</li><li><b>Open the file.</b> If Android asks, allow your browser to install apps from this source (Settings, Install unknown apps).</li><li><b>Tap Install</b>, then open <b>Green Com</b> from your home screen.</li><li><b>Sign in</b> with your Green Com Microsoft 365 account.</li></ol>
    <h2 style="font-weight:400;font-size:22px">iPhone, or without the installer</h2>
    <ol class="steps"><li>Open <b><?= h(base_url() ?: 'the Control Centre address') ?></b> in Safari or Chrome.</li><li>Tap <b>Share</b> (iPhone) or the <b>menu</b> (Android), then <b>Add to Home Screen</b>.</li><li>Open it from your home screen and sign in.</li></ol>
  </div>
  <div class="phone" aria-hidden="true"><div class="notch"></div><div class="scr">
    <div class="hello">Your <em>queue</em></div>
    <div class="row"><b>Quick screen</b>New ERP tender logged today</div>
    <div class="row"><b>Arithmetic check</b>Price schedule ready<div class="bar"><i style="width:60%"></i></div></div>
    <div class="row"><b>Review a meeting</b>Visit verified on site</div>
  </div></div>
</div></main>
<?php public_foot();
