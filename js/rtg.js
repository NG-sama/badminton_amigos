let currentSchedule = null;
let currentSetup    = null;

// ── Math helpers ───────────────────────────────────────────────────────────────

function nChooseK(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let result = 1;
  for (let i = 0; i < k; i++) result = result * (n - i) / (i + 1);
  return Math.round(result);
}

function sitsOutPerRound(n, courts) {
  if (courts === 2 && n >= 8) return n - 8;
  if (courts === 2 && n >= 6) return n - 6;
  return Math.max(0, n - 4);
}

function computeDefaultRounds(n, courts) {
  const so = sitsOutPerRound(n, courts);
  return so === 0 ? 10 : Math.min(20, nChooseK(n, so));
}

// ── Array utilities ────────────────────────────────────────────────────────────

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortWithShuffledTies(players, sitCount) {
  const pairs = players.map(p => ({ p, c: sitCount[p] }));
  shuffleArray(pairs);
  pairs.sort((a, b) => a.c - b.c);
  return pairs.map(x => x.p);
}

// ── Algorithm core ─────────────────────────────────────────────────────────────

function partnerKey(p1, p2) {
  return p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
}

function bestPairing(active4, partnerCount) {
  const [a, b, c, d] = active4;
  const pc = (p, q) => partnerCount[partnerKey(p, q)] || 0;
  const opts = [
    { team1: [a, b], team2: [c, d], cost: pc(a, b) + pc(c, d) },
    { team1: [a, c], team2: [b, d], cost: pc(a, c) + pc(b, d) },
    { team1: [a, d], team2: [b, c], cost: pc(a, d) + pc(b, c) },
  ];
  const min = Math.min(opts[0].cost, opts[1].cost, opts[2].cost);
  const tied = opts.filter(o => o.cost === min);
  return tied[Math.floor(Math.random() * tied.length)];
}

function recordDoublesMatch(partnerCount, team1, team2) {
  if (team1.length === 2) {
    const k = partnerKey(team1[0], team1[1]);
    partnerCount[k] = (partnerCount[k] || 0) + 1;
  }
  if (team2.length === 2) {
    const k = partnerKey(team2[0], team2[1]);
    partnerCount[k] = (partnerCount[k] || 0) + 1;
  }
}

function generateSchedule(players, courts, numRounds) {
  const n = players.length;
  const so = sitsOutPerRound(n, courts);
  const sitCount = Object.fromEntries(players.map(p => [p, 0]));
  const partnerCount = {};
  const schedule = [];

  for (let r = 1; r <= numRounds; r++) {
    const ordered    = sortWithShuffledTies(players, sitCount);
    const sittingOut = ordered.slice(0, so);
    const active     = ordered.slice(so);
    sittingOut.forEach(p => { sitCount[p]++; });

    const matches = [];

    if (courts === 2 && n >= 8) {
      shuffleArray(active);
      const b1 = bestPairing(active.slice(0, 4), partnerCount);
      recordDoublesMatch(partnerCount, b1.team1, b1.team2);
      const b2 = bestPairing(active.slice(4, 8), partnerCount);
      recordDoublesMatch(partnerCount, b2.team1, b2.team2);
      matches.push({ court: 'C1', team1: b1.team1, team2: b1.team2, isSingles: false });
      matches.push({ court: 'C2', team1: b2.team1, team2: b2.team2, isSingles: false });

    } else if (courts === 2 && n >= 6) {
      shuffleArray(active);
      const b1 = bestPairing(active.slice(0, 4), partnerCount);
      recordDoublesMatch(partnerCount, b1.team1, b1.team2);
      matches.push({ court: 'C1', team1: b1.team1, team2: b1.team2, isSingles: false });
      matches.push({ court: 'C2', team1: [active[4]], team2: [active[5]], isSingles: true });

    } else {
      const b1 = bestPairing(active, partnerCount);
      recordDoublesMatch(partnerCount, b1.team1, b1.team2);
      matches.push({ court: 'C1', team1: b1.team1, team2: b1.team2, isSingles: false });
    }

    schedule.push({ roundNum: r, matches, sittingOut });
  }

  return schedule;
}

// ── Setup ──────────────────────────────────────────────────────────────────────

function buildPlayerCheckboxes(players) {
  const container = document.getElementById('player-checks');
  container.innerHTML = players.map(p => `
    <div class="check-btn">
      <input type="checkbox" id="chk-${p}" value="${p}">
      <label for="chk-${p}">${p}</label>
    </div>`).join('');
}

function getAttendees() {
  return Array.from(document.querySelectorAll('#player-checks input:checked'))
    .map(el => el.value);
}

function getCourts() {
  return parseInt(document.querySelector('input[name="courts"]:checked').value, 10);
}

function updateRoundsPlaceholder() {
  const players = getAttendees();
  const courts  = getCourts();
  const def = players.length >= 4 ? computeDefaultRounds(players.length, courts) : '';
  document.getElementById('rtg-rounds').placeholder = def !== '' ? String(def) : 'auto';
}

function getSetup() {
  const date    = document.getElementById('rtg-date').value;
  const courts  = getCourts();
  const players = getAttendees();
  const rawRounds = parseInt(document.getElementById('rtg-rounds').value, 10);
  const rounds  = rawRounds >= 1 ? rawRounds : computeDefaultRounds(players.length, courts);

  if (players.length < 4) {
    alert('Select at least 4 players to generate a schedule.');
    return null;
  }
  if (!date) {
    alert('Please enter a date.');
    return null;
  }

  return { date, courts, players, rounds };
}

function handleGenerate() {
  const setup = getSetup();
  if (!setup) return;
  currentSetup     = setup;
  currentSchedule  = generateSchedule(setup.players, setup.courts, setup.rounds);
  renderSchedule(currentSchedule, setup.date);
}

function handleRegenerate() {
  if (!currentSetup) return;
  currentSchedule = generateSchedule(currentSetup.players, currentSetup.courts, currentSetup.rounds);
  renderSchedule(currentSchedule, currentSetup.date);
  document.getElementById('json-section').hidden = true;
}

// ── Render ─────────────────────────────────────────────────────────────────────

function buildMatchEntry(match, ri, mi) {
  const teamA = match.isSingles ? match.team1[0] : match.team1.join(' + ');
  const teamB = match.isSingles ? match.team2[0] : match.team2.join(' + ');
  const label = match.isSingles
    ? `${match.team1[0]} vs ${match.team2[0]}`
    : `${match.team1.join(' + ')} vs ${match.team2.join(' + ')}`;

  return `
    <div class="match-entry">
      <div class="match-label">
        <span class="match-tag">${match.court}</span>
        ${label}
      </div>
      <div class="field-group">
        <label for="score-r${ri}-m${mi}">Score</label>
        <input type="text" id="score-r${ri}-m${mi}" class="score-input" placeholder="21-15">
      </div>
      <div class="field-group">
        <span class="field-label">Result</span>
        <div class="radio-group">
          <div class="radio-btn">
            <input type="radio" name="result-r${ri}-m${mi}" id="res-r${ri}-m${mi}-t1" value="team1" checked>
            <label for="res-r${ri}-m${mi}-t1">${teamA} Won</label>
          </div>
          <div class="radio-btn">
            <input type="radio" name="result-r${ri}-m${mi}" id="res-r${ri}-m${mi}-draw" value="draw">
            <label for="res-r${ri}-m${mi}-draw">Draw</label>
          </div>
          <div class="radio-btn">
            <input type="radio" name="result-r${ri}-m${mi}" id="res-r${ri}-m${mi}-t2" value="team2">
            <label for="res-r${ri}-m${mi}-t2">${teamB} Won</label>
          </div>
        </div>
      </div>
    </div>`;
}

function buildRoundCard(round, ri) {
  const sitText = round.sittingOut.length
    ? `Sitting out: ${round.sittingOut.join(', ')}`
    : 'All playing';

  return `
    <div class="round-card">
      <div class="round-header">
        <span class="round-label">Round ${round.roundNum}</span>
        <span class="sit-out">${sitText}</span>
      </div>
      ${round.matches.map((m, mi) => buildMatchEntry(m, ri, mi)).join('')}
    </div>`;
}

function renderSchedule(schedule, date) {
  document.getElementById('rounds-list').innerHTML =
    schedule.map((r, ri) => buildRoundCard(r, ri)).join('');
  const section = document.getElementById('schedule-section');
  section.hidden = false;
  section.scrollIntoView({ behavior: 'smooth' });
}

// ── Output ─────────────────────────────────────────────────────────────────────

function collectResults() {
  const results = [];
  let allFilled = true;

  currentSchedule.forEach((round, ri) => {
    round.matches.forEach((match, mi) => {
      const scoreEl = document.getElementById(`score-r${ri}-m${mi}`);
      const score   = scoreEl.value.trim();
      if (!score) {
        allFilled = false;
        scoreEl.classList.add('input-error');
      } else {
        scoreEl.classList.remove('input-error');
      }
      const result = document.querySelector(`input[name="result-r${ri}-m${mi}"]:checked`).value;
      results.push({
        date:   currentSetup.date,
        round:  `R${round.roundNum}`,
        court:  match.court,
        team1:  match.team1,
        team2:  match.team2,
        score,
        result,
      });
    });
  });

  if (!allFilled) {
    alert('Please enter scores for all matches before generating JSON.');
    return null;
  }

  return results;
}

function generateJson() {
  const data = collectResults();
  if (!data) return;
  document.getElementById('json-output').value = JSON.stringify(data, null, 2);
  const jsonSection = document.getElementById('json-section');
  jsonSection.hidden = false;
  jsonSection.scrollIntoView({ behavior: 'smooth' });
}

function copyJson() {
  const ta  = document.getElementById('json-output');
  const btn = document.getElementById('copy-btn');
  navigator.clipboard.writeText(ta.value).then(() => {
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
  });
}

// ── Init ───────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('rtg-date').value = new Date().toISOString().split('T')[0];

  const generateBtn = document.getElementById('generate-btn');
  generateBtn.disabled = true;
  generateBtn.textContent = 'Loading players…';

  let players;
  try {
    players = await fetch('data/players.json').then(r => r.json());
  } catch {
    document.getElementById('player-checks').innerHTML =
      '<p class="empty-msg">Could not load players.json — open via a server, not file://</p>';
    generateBtn.textContent = 'Generate Schedule';
    return;
  }

  buildPlayerCheckboxes(players);
  updateRoundsPlaceholder();
  generateBtn.disabled = false;
  generateBtn.textContent = 'Generate Schedule';

  document.querySelectorAll('input[name="courts"]')
    .forEach(r => r.addEventListener('change', updateRoundsPlaceholder));
  document.getElementById('player-checks')
    .addEventListener('change', updateRoundsPlaceholder);

  document.getElementById('generate-btn').addEventListener('click', handleGenerate);
  document.getElementById('regenerate-btn').addEventListener('click', handleRegenerate);
  document.getElementById('gen-json-btn').addEventListener('click', generateJson);
  document.getElementById('copy-btn').addEventListener('click', copyJson);
});
