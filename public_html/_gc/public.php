<?php
/** Shared head and footer for the public pages (home, SOPs, sign-in, app download). */
declare(strict_types=1);

function public_head(string $title, string $description, string $bodyClass = ''): void {
    if (installed()) start_session(); // before any output, so the session cookie can be sent
    page_headers();
    $b = h(rel(''));
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">';
    echo '<title>' . h($title) . '</title><meta name="description" content="' . h($description) . '">';
    echo '<meta name="theme-color" content="#ffffff"><link rel="manifest" href="' . $b . 'manifest.webmanifest">';
    echo '<link rel="icon" type="image/png" sizes="32x32" href="' . $b . 'assets/icon-32.png"><link rel="apple-touch-icon" href="' . $b . 'assets/icon-180.png">';
    echo '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>';
    echo '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700&family=Inter:wght@400;500;600&display=swap">';
    echo '<link rel="stylesheet" href="' . $b . 'assets/site.css?v=' . asset_v('site.css') . '"></head><body class="' . h($bodyClass) . '">';
}

function public_nav(bool $solid = false): void {
    $b = h(rel(''));
    $u = installed() ? current_user() : null;
    echo '<header class="nav' . ($solid ? ' solid' : '') . '"><div class="nav-in"><a class="brand" href="' . $b . '"><img src="' . $b . 'assets/logo.png" alt="Green Com Enterprise Solutions Limited" width="1368" height="223"></a>';
    echo '<nav class="links" aria-label="Main"><a href="' . $b . '#values">Values</a><a href="' . $b . '#practice">Best practice</a><a href="' . $b . '#sops">SOPs</a><a href="' . $b . 'download/">Mobile app</a></nav>';
    echo $u ? '<a class="cta" href="' . $b . 'app/">Open the system</a>' : '<a class="cta" href="' . $b . 'login.php">Staff sign in</a>';
    echo '</div></header>';
}

function public_foot(): void {
    $b = h(rel(''));
    echo '<footer class="foot"><div class="wrap foot-in"><div><img src="' . $b . 'assets/logo.png" alt="Green Com Enterprise Solutions Limited" class="foot-logo" width="1368" height="223"><p>Marketing &amp; Bids Control Centre · for Green Com staff</p></div>';
    echo '<div class="foot-links"><a href="' . $b . 'sop/?doc=marketing">Marketing SOP</a><a href="' . $b . 'sop/?doc=bidding">Bidding SOP</a><a href="' . $b . 'download/">Android app</a><a href="' . $b . 'login.php">Staff sign in</a></div>';
    echo '<p class="small">&copy; ' . date('Y') . ' Green Com Enterprise Solutions Limited. Internal system: access is limited to Green Com staff accounts and every action is recorded.</p></div></footer>';
    echo '<script>if("serviceWorker" in navigator){navigator.serviceWorker.register("' . $b . 'sw.js").catch(function(){});}</script>';
    echo '</body></html>';
}
