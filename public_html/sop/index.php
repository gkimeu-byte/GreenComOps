<?php
/** Reader for the Marketing and Bidding SOPs: the Director's current version (or the issued text). Full text for signed-in staff, or for everyone when the administrator makes the SOPs public. */
declare(strict_types=1);
require __DIR__ . '/../_gc/bootstrap.php';
require __DIR__ . '/../_gc/public.php';
require __DIR__ . '/../_gc/sops.php';
$docKey = ($_GET['doc'] ?? 'bidding') === 'marketing' ? 'marketing' : 'bidding';
$doc = sop_load($docKey);
$public = installed() ? (bool)setting('sop_public', false) : false;
$user = installed() ? current_user() : null;
$full = $public || $user;
$b = h(rel(''));
$sections = $doc['sections'];
$updated = !empty($doc['updatedAt']) ? date('j M Y', (int)($doc['updatedAt'] / 1000)) : '';
public_head($doc['title'] . ' · Green Com', $doc['subtitle'], 'doc');
public_nav(true);
?>
<div class="docwrap">
  <nav class="toc" aria-label="Contents">
    <div class="tt">Contents</div>
    <?php foreach ($sections as $s): ?><a href="#<?= h($s['id']) ?>"><?= h($s['title']) ?></a><?php endforeach; ?>
    <div class="tt" style="margin-top:20px">Other SOP</div>
    <a href="?doc=<?= $docKey === 'marketing' ? 'bidding' : 'marketing' ?>"><?= $docKey === 'marketing' ? 'Bidding Department SOPs' : 'Marketing Department SOPs' ?></a>
    <?php if (sop_can_edit($user)): ?><div class="tt" style="margin-top:20px">Director</div><a href="<?= $b ?>app/#sops-<?= $docKey ?>">Edit this SOP &#8594;</a><?php endif; ?>
  </nav>
  <article class="docbody">
    <span class="eyebrow" style="color:#1e6041"><?= h(SOP_KEYS[$docKey]) ?></span>
    <h1><?= h($doc['title']) ?></h1>
    <p style="font-size:17px;color:#4b5d53;margin:12px 0 0"><?= h($doc['subtitle']) ?></p>
    <div class="docmeta"><?php foreach ($doc['meta'] as $m): ?><span><?= h($m) ?></span><?php endforeach; ?>
      <?php if ($updated): ?><span>Revision <?= (int)$doc['version'] ?> · updated <?= h($updated) ?> by <?= h($doc['updatedBy']) ?></span><?php endif; ?></div>
    <?php if ($full): ?>
      <?php foreach ($sections as $s): ?><h2 id="<?= h($s['id']) ?>"><?= h($s['title']) ?></h2><?= $s['html'] ?><?php endforeach; ?>
    <?php else: ?>
      <?php $s = $sections[0]; ?><h2 id="<?= h($s['id']) ?>"><?= h($s['title']) ?></h2><?= $s['html'] ?>
      <div class="gate box">
        <h3 style="margin-top:0">The full procedures are for Green Com staff</h3>
        <p>This document is internal. Sign in with your company Microsoft 365 account to read every procedure, step and checklist.</p>
        <a class="btn primary" href="<?= $b ?>login.php" style="margin-top:8px">Staff sign in &#8594;</a>
      </div>
    <?php endif; ?>
  </article>
</div>
<?php public_foot();
