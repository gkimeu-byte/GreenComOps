<?php
declare(strict_types=1);
require __DIR__ . '/_gc/bootstrap.php';
require __DIR__ . '/_gc/public.php';
if (!installed() && is_dir(__DIR__ . '/install')) { header('Location: install/'); exit; }
$b = h(rel(''));
$ic = function (string $p, int $s = 20): string { return '<svg width="' . $s . '" height="' . $s . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' . $p . '"/></svg>'; };
$I = [
 'shield' => 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'scale' => 'M12 3v18M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0zM8 21h8',
 'target' => 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
 'users' => 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
 'heart' => 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
 'check' => 'M20 6L9 17l-5-5', 'pin' => 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
 'clock' => 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2', 'doc' => 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6',
 'map' => 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14', 'coins' => 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
 'flag' => 'M4 22V4M4 4h13l-2 4 2 4H4', 'eye' => 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
 'list' => 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', 'award' => 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14l-1.5 7 5-3 5 3-1.5-7',
 'stamp' => 'M5 21h14M6 17h12v-3a2 2 0 0 0-2-2h-2l1-6a3 3 0 1 0-6 0l1 6H8a2 2 0 0 0-2 2z', 'phone' => 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
 'book' => 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5', 'lock' => 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
];
$values = [
 ['Honesty', 'shield', 'We tell clients, colleagues and management the truth: real visits, real numbers, real capability. A record that is not true is worth nothing.'],
 ['Integrity', 'scale', 'We compete on merit. Our business operates in full compliance with all applicable procurement regulations.'],
 ['Accountability', 'target', 'Every tender has one named owner and every commitment has a date. We record what we decide and stand behind it.'],
 ['Excellence', 'award', 'Comply first, impress second: complete, accurate bids in the client\'s exact format, checked twice before they leave.'],
 ['Teamwork', 'users', 'Marketing opens doors, the Bid team builds the offer, the technical team delivers. Prepare, check, sign off, approve: together.'],
 ['Client focus', 'heart', 'We listen first, promise only what we can deliver and follow up until the client has what was agreed.'],
];
$mkt = [
 ['Meet before the advert', 'users', 'Build the relationship with the Accounting Officer and user department early. Once a tender is advertised, contact goes only through the procurement office, in writing.'],
 ['Prove every visit', 'pin', 'Check in and out with the GreenCom Check-In app on site. A visit counts only with GPS inside the client fence and at least 20 minutes on site.'],
 ['Minute it within 24 hours', 'doc', 'Write who attended, what the client needs, the decisions, commitments with owners and dates, and the next step.'],
 ['Map the decision makers', 'map', 'Keep a stakeholder map for every institution: role in the decision, influence, stance and a named champion.'],
 ['Qualify before you chase', 'target', 'Score every opportunity before spending money on it. Effort goes to tenders we can win and deliver at a healthy margin.'],
 ['Spend honestly', 'coins', 'Every marketing shilling is tied to a tender, approved one level above you, paid by Finance and accounted for with receipts.'],
 ['Follow up on time', 'clock', 'Every meeting ends with owned, dated actions. Overdue follow-ups surface on your home page until they are done.'],
 ['Review every week', 'eye', 'A weekly pipeline review catches stale tenders, missing minutes and visits that need a second look.'],
];
$bid = [
 ['Never miss a deadline', 'clock', 'Plan backwards from closing and submit at least 48 hours early. Late bids are rejected, however good they are.'],
 ['Comply first, impress second', 'check', 'A bid that fails one mandatory requirement scores zero. Build the compliance matrix before you write.'],
 ['Use the client\'s formats exactly', 'doc', 'Fill forms and price schedules exactly as issued: same lines, order, units and currency.'],
 ['One owner, one price', 'flag', 'Every bid has one named Bid Manager and one Director-approved price. Any price change is re-checked and re-approved.'],
 ['Promise only what we can deliver', 'shield', 'Confirm staff and capability with the technical team before committing to anything in a proposal.'],
 ['Check before it goes out', 'stamp', 'Junior prepares, Senior checks, the Bid Manager signs off, the Director approves. Nothing reaches a client without sign-off.'],
 ['Record everything', 'list', 'Decisions, questions, versions, approvals and client contact are recorded the same working day.'],
 ['Learn from every result', 'award', 'Hold a lessons-learned review within two weeks of every result, won or lost, and update the templates.'],
];
public_head('Green Com · Marketing & Bids Control Centre', 'Green Com Enterprise Solutions Limited — how we market, bid and win tenders honestly. Staff sign in, standard operating procedures and the mobile app.', 'home');
public_nav();
?>
<main>
<section class="hero" aria-label="Introduction">
  <div class="float f1" aria-hidden="true"><span class="ic"><?= $ic($I['pin'], 16) ?></span><span><b>Visit verified</b><small>GPS inside the client fence · 55 min on site</small></span></div>
  <div class="float f2" aria-hidden="true"><span class="ic o"><?= $ic($I['clock'], 16) ?></span><span><b>Bid submitted</b><small>52 hours before closing</small></span></div>
  <div class="float f3" aria-hidden="true"><span class="ic"><?= $ic($I['check'], 16) ?></span><span><b>Mandatory documents</b><small>16 of 16 valid at closing</small></span></div>
  <div class="float f4" aria-hidden="true"><span class="ic o"><?= $ic($I['stamp'], 16) ?></span><span><b>Director approval</b><small>price and submission signed off</small></span></div>
  <div class="wrap">
    <span class="eyebrow">Marketing &amp; Bids Control Centre</span>
    <h1>Winning tenders<br>the <em>honest way</em></h1>
    <p class="lead">Every lead, client visit, bid and contract at Green Com Enterprise Solutions runs through one system, with proof at every step and approvals nobody can fake.</p>
    <div class="actions"><a class="btn primary" href="<?= $b ?>login.php">Staff sign in <span class="arr">&#8594;</span></a><a class="btn ghost" href="#sops">Read our SOPs</a></div>
  </div>

</section>

<section class="pipe" aria-label="How a tender moves">
  <div class="wrap">
    <h2 class="rv">From first lead to <span style="color:var(--orange)">signed contract</span></h2>
    <p class="sub rv">Eight stages, each closed by a gate that the records must prove.</p>
    <svg viewBox="0 0 1100 200" role="img" aria-label="Eight stages: lead, qualify, engage, bid, award, contract, deliver, close">
      <defs>
        <linearGradient id="pg" x1="0" x2="1"><stop offset="0" stop-color="#1e6041"/><stop offset="1" stop-color="#f06725"/></linearGradient>
      </defs>
      <path id="pp" d="M40 110 C 140 40, 220 40, 300 100 S 460 170, 560 100 S 720 30, 820 100 S 980 170, 1060 100" fill="none" stroke="#e4ebe7" stroke-width="2"/>
      <path d="M40 110 C 140 40, 220 40, 300 100 S 460 170, 560 100 S 720 30, 820 100 S 980 170, 1060 100" fill="none" stroke="url(#pg)" stroke-width="2.5" stroke-dasharray="6 10"><animate attributeName="stroke-dashoffset" from="160" to="0" dur="4s" repeatCount="indefinite"/></path>
      <circle r="6" fill="#f06725"><animateMotion dur="9s" repeatCount="indefinite"><mpath href="#pp"/></animateMotion></circle>
      <?php $st = [[40,110,'Lead'],[185,58,'Qualify'],[300,100,'Engage'],[430,142,'Bid'],[560,100,'Award'],[690,58,'Contract'],[820,100,'Deliver'],[1060,100,'Close']];
      foreach ($st as $i => [$x, $y, $l]): ?>
      <g class="st"><circle cx="<?= $x ?>" cy="<?= $y ?>" r="7" fill="#fff" stroke="<?= $i === 7 ? '#f06725' : '#1e6041' ?>" stroke-width="2"/><text class="n" x="<?= $x ?>" y="<?= $y < 100 ? $y - 18 : $y + 30 ?>" text-anchor="middle"><?= sprintf('%02d', $i + 1) ?></text><text x="<?= $x ?>" y="<?= $y < 100 ? $y - 34 : $y + 46 ?>" text-anchor="middle"><?= h($l) ?></text></g>
      <?php endforeach; ?>
    </svg>
  </div>
</section>

<section class="s values" id="values">
  <div class="wrap">
    <div class="s-head rv"><div><span class="eyebrow">Who we are</span><h2>Our core <em>values</em></h2></div><p>Six values guide every client visit, every bid and every shilling we spend. The system is built to make living them the easy path.</p></div>
    <div class="grid3">
      <?php foreach ($values as $i => [$t, $k, $d]): ?>
      <article class="card rv"><span class="num"><?= sprintf('%02d', $i + 1) ?></span><span class="ico<?= $i % 2 ? ' o' : '' ?>"><?= $ic($I[$k]) ?></span><div class="big"><?= h($t) ?></div><p><?= h($d) ?></p></article>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="s alt" id="practice">
  <div class="wrap">
    <div class="s-head rv"><div><span class="eyebrow">How we work</span><h2>Best practice in <em>marketing</em> and <em>bidding</em></h2></div><p>The habits behind every win. Each one is built into the system, so the right way is also the fastest way.</p></div>
    <div class="tabs" role="tablist"><button class="on" role="tab" aria-selected="true" data-tab="mkt">Marketing</button><button role="tab" aria-selected="false" data-tab="bid">Bidding</button></div>
    <div class="grid3" data-pane="mkt">
      <?php foreach ($mkt as $i => [$t, $k, $d]): ?>
      <article class="card rv"><span class="num"><?= sprintf('%02d', $i + 1) ?></span><span class="ico"><?= $ic($I[$k]) ?></span><h3><?= h($t) ?></h3><p><?= h($d) ?></p></article>
      <?php endforeach; ?>
    </div>
    <div class="grid3" data-pane="bid" hidden>
      <?php foreach ($bid as $i => [$t, $k, $d]): ?>
      <article class="card rv"><span class="num"><?= sprintf('%02d', $i + 1) ?></span><span class="ico o"><?= $ic($I[$k]) ?></span><h3><?= h($t) ?></h3><p><?= h($d) ?></p></article>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="s pillars">
  <div class="wrap">
    <span class="eyebrow">What we stand on</span>
    <h2>Three pillars of <span style="color:var(--orange)">every win</span></h2>
    <p class="small" style="max-width:560px;margin:12px auto 0;font-size:15px">Honest engagement opens the door, compliant bids win the tender, and delivered results bring the next one.</p>
    <div class="pill3">
      <article class="card rv"><span class="k">01</span><h3>Honest engagement</h3><p>Real, verified client visits and relationships built before the advert.</p></article>
      <article class="card rv"><span class="k">02</span><h3>Compliant bids</h3><p>Every mandatory requirement met, checked twice, approved once.</p></article>
      <article class="card rv"><span class="k">03</span><h3>Delivered results</h3><p>Promises kept, completion letters earned, references that win.</p></article>
    </div>
  </div>
</section>

<section class="s alt" id="sops">
  <div class="wrap">
    <div class="s-head rv"><div><span class="eyebrow">Read the procedures</span><h2>Standard operating <em>procedures</em></h2></div><p>The step-by-step rules every Green Com marketer and bid team member follows. Read them here; the system walks you through them as you work.</p></div>
    <div class="sopgrid">
      <article class="sopcard rv">
        <span class="eyebrow">Marketing Department</span>
        <h3>Marketing SOP</h3>
        <div class="meta">18 procedures · prospecting, engagement rules, verified visits, marketing fees, handover, weekly review</div>
        <ul><li>Meeting clients the right way, before and after the advert</li><li>GPS check-in, minutes and supervisor review</li><li>Marketing fees, approvals and receipts</li></ul>
        <a class="btn mint" href="<?= $b ?>sop/?doc=marketing">Read the Marketing SOP <span class="arr">&#8594;</span></a>
      </article>
      <article class="sopcard b rv">
        <span class="eyebrow">Bidding Department</span>
        <h3>Bidding SOP</h3>
        <div class="meta">15 procedures · find, decide, prepare, price, review, submit, follow up and hand over</div>
        <ul><li>Bid / No-Bid scorecard and the 48-hour submission rule</li><li>Compliance, pricing, Red Team review and approval</li><li>Contract handover, completion letters and lessons learned</li></ul>
        <a class="btn primary" href="<?= $b ?>sop/?doc=bidding">Read the Bidding SOP <span class="arr">&#8594;</span></a>
      </article>
    </div>
  </div>
</section>

<section class="s">
  <div class="wrap appband">
    <div class="rv">
      <span class="eyebrow">On your phone</span>
      <h2>Your work, <span style="color:var(--orange)">wherever the client is</span></h2>
      <p style="color:var(--muted);max-width:520px">Install the Green Com app on your Android phone to see your work queue, closing dates and tender details on the go. Sign in with the same company Microsoft 365 account.</p>
      <div class="actions" style="display:flex;gap:12px;flex-wrap:wrap;margin-top:24px"><a class="btn mint" href="<?= $b ?>download/"><?= $ic($I['phone'], 18) ?> Download the Android app</a><a class="btn ghost" href="<?= $b ?>login.php">Use it in the browser</a></div>
    </div>
    <div class="phone" aria-hidden="true"><div class="notch"></div><div class="scr">
      <div class="hello">Good morning, <em>George</em></div>
      <div class="row"><b>My work · 4 items</b>Decide Bid / No-Bid on a new tender</div>
      <div class="row"><b>Closing in 3 days</b>ERP implementation<div class="bar"><i style="width:78%"></i></div></div>
      <div class="row"><b>Visit verified</b>Check-in 25 m from site · 55 min</div>
      <div class="row"><b>Weekly brief ready</b>For the Director</div>
    </div></div>
  </div>
</section>
</main>
<script src="<?= $b ?>assets/land.js?v=<?= asset_v('land.js') ?>"></script>
<?php public_foot();
