'use strict';

function renderMissionBrief(container, brief, giver) {
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };
  const number = (value) => Number.isFinite(value) ? value.toLocaleString() : '';
  const percent = (value) => new Intl.NumberFormat(undefined, {
    style: 'percent', maximumFractionDigits: 1,
  }).format(value);
  const money = (value, currency) => number(value) + (currency === 'MER' ? ' merits' : ' aUEC');
  const sections = [];
  function section(title) {
    const group = node('section');
    group.append(node('h3', title));
    sections.push(group);
    return group;
  }
  function facts(title, entries) {
    const rows = entries.filter(([, value]) => value !== '' && value != null);
    if (!rows.length) return;
    const list = node('dl');
    for (const [label, value] of rows) {
      const row = node('div');
      row.append(node('dt', label), node('dd', value));
      list.append(row);
    }
    section(title).append(list);
  }
  function list(parent, lines) {
    const ul = node('ul');
    for (const line of lines) ul.append(node('li', line));
    parent.append(ul);
  }

  const f = brief?.facts;
  const observed = brief?.community?.payout;
  const report = brief?.community?.facts;
  const p = brief?.payout;
  let payout = '';
  if (observed?.samples && Number.isFinite(observed.median)) {
    payout = money(observed.median, observed.currency) + ' · ' + observed.samples + ' reports'
      + (observed.ocrOnly ? ' · board scans' : '');
  } else if (Number.isFinite(p?.max)) {
    const range = p.min && p.min !== p.max ? number(p.min) + '–' : p.min ? '' : 'Up to ';
    payout = (brief.payoutEstimated ? 'Estimated · ' : '') + range + money(p.max, p.currency);
  }

  facts('Contract details', [
    ['Giver', giver || brief?.giver],
    ['Contract type', brief?.missionType],
    ['Expected payout', payout],
    ['Difficulty', Number.isFinite(f?.diff) ? f.diff + ' / 7' : ''],
    ['Estimated run time', Number.isFinite(f?.dur) ? f.dur + ' min' : ''],
    ['Retake cooldown', Number.isFinite(f?.cd) ? f.cd + (f.cdVar ? ' ± ' + f.cdVar : '') + ' min' : ''],
    ['Restrictions', [brief?.illegal && 'Illegal contract', f?.noRetry && 'No retry if failed'].filter(Boolean).join(' · ')],
    ['Offered at', brief?.whereToGet?.join(' · ')],
    ['Rank required', brief?.rankRequiredName ?? brief?.rankRequired],
    ['Usually flown', report?.ships?.[0]?.ship],
    ['Reported difficulty', Number.isFinite(report?.difficulty) && report.difficultyAnswers ? report.difficulty + ' · ' + report.difficultyAnswers + ' reports' : ''],
    ['Reported solo rate', Number.isFinite(report?.soloRate) && report.soloAnswers ? percent(report.soloRate) + ' · ' + report.soloAnswers + ' reports' : ''],
    ['Reported combat', report?.combatTop?.replaceAll('_', ' ')],
  ]);

  const rep = brief?.repBar;
  const reputation = (entries, sign, label) => (entries ?? []).map(({ faction, scope, amount }) =>
    [label, [faction, scope === 'FactionReputation' ? '' : scope, sign + number(Math.abs(amount))].filter(Boolean).join(' · ')]);
  facts('Faction standing', [
    ...reputation(brief?.reputationGained, '+', 'Reputation gained'),
    ...reputation(brief?.reputationLost, '−', 'Reputation lost'),
    ['Estimated standing', rep?.noData ? 'Unavailable' : rep?.standing],
    ['Inferred minimum rank', brief?.inferredRank],
    ['Next rank', rep?.nextName],
    ['Rank progress', !rep?.noData && Number.isFinite(rep?.estimate) && Number.isFinite(rep?.curMin) &&
      rep.nextMin > rep.curMin ? percent(Math.min(1, Math.max(0, (rep.estimate - rep.curMin) / (rep.nextMin - rep.curMin)))) : ''],
    ['Next rank rewards', rep?.nextRewards?.join(' · ')],
    ['Standing note', rep?.offTrack ? 'This contract does not advance this standing.' : ''],
  ]);

  if (brief?.itemRewards?.length) {
    list(section('Physical rewards'), brief.itemRewards.map(({ name, amount, owned }) =>
      name + (amount > 1 ? ' ×' + amount : '') + (owned ? ' · Received' : '')));
  }
  if (brief?.pools?.length) {
    const totals = brief.totals;
    const blueprints = section('Blueprints' + (totals ? ' · ' + totals.owned + '/' + totals.total + ' owned' : ''));
    if (brief.ambiguous) blueprints.append(node('p', 'Multiple variants share this name. Pool odds are approximate.'));
    blueprints.append(node('p', 'Drop chances are shown within each pool.'));
    for (const [index, { blueprints: entries }] of brief.pools.entries()) {
      if (brief.pools.length > 1) blueprints.append(node('h4', 'Pool ' + (index + 1)));
      const weight = entries.reduce((sum, item) => sum + (item.chance || 0), 0);
      list(blueprints, [...entries].sort((a, b) => Number(a.owned) - Number(b.owned)).map((item) =>
        [item.name, item.sub || item.tab, weight && Number.isFinite(item.chance) ? percent(item.chance / weight) : '',
          item.owned ? 'Owned' + (['manual', 'default'].includes(item.source) ? ' (' + item.source + ')' : '') : 'Uncollected']
          .filter(Boolean).join(' · ')));
    }
  } else if (brief && !brief.eventTrack) {
    section('Blueprints').append(node('p', 'No blueprint pool listed for this contract.'));
  }
  if (brief?.otherPools?.length) {
    list(section('Other regional pools'), brief.otherPools.map(({ places, owned, total }) =>
      (places.join(' · ') || 'Another region') + ' · ' + owned + '/' + total + ' owned'));
  }
  if (brief?.eventTrack?.name) section(brief.eventTrack.name).append(node('p', brief.eventTrack.note || 'This mission counts toward the event.'));
  const sourceNotes = [];
  if (brief?.patch) sourceNotes.push('Tracker dataset ' + brief.patch);
  if (brief?.build && brief.patch && !brief.patch.includes(brief.build)) sourceNotes.push('Game build ' + brief.build);
  if (brief?.envIsLive === false) sourceNotes.push('Test environment');
  if (sourceNotes.length) sections.push(node('small', sourceNotes.join(' · ')));
  container.replaceChildren(...sections);
}


function renderMissionTracker(container, tracker, activity) {
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const dashboard = make('div');
  dashboard.className = 'tracker-activity';
  if (activity) renderTrackerActivity(dashboard, activity);
  else dashboard.append(make('p', 'Session and collection history are unavailable on the PC.'));
  const selection = make('details');
  if (tracker.title) selection.append(make('summary', tracker.title + (tracker.completed ? ' · Completed' : '')));
  else selection.append(make('summary', 'Accepted missions'));
  const details = make('div');
  if (tracker.title) renderMissionBrief(details, tracker, tracker.giver);
  const missions = (Array.isArray(tracker.missions) ? tracker.missions : [])
    .filter(mission => mission?.title && (mission.contractKey !== tracker.contractKey || !tracker.contractKey));
  if (missions.length) {
    const list = make('ul');
    for (const mission of missions) list.append(make('li', mission.title));
    const active = make('section');
    active.append(make('h3', 'Other accepted missions'), list);
    details.append(active);
  }
  selection.open = container.querySelector('.tracker-contract')?.open ?? false;
  selection.className = 'tracker-contract';
  selection.append(details);
  container.replaceChildren(dashboard, ...(tracker.title || missions.length ? [selection] : []));
}

function renderTrackerActivity(container, activity) {
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  };
  function section(label) {
    const group = node('section');
    group.append(node('h3', 'ra-h', label));
    container.append(group);
    return group;
  }
  function compact(value) {
    if (!Number.isFinite(value)) return '—';
    if (value >= 1000000) return Number((value / 1000000).toFixed(1)) + 'm';
    if (value >= 10000) return Math.round(value / 1000) + 'k';
    if (value >= 1000) return Number((value / 1000).toFixed(1)) + 'k';
    return String(value);
  }
  function timeLabel(iso) {
    const date = new Date(iso);
    if (!iso || !Number.isFinite(date.getTime())) return '';
    if (!activity.timeRelative) {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' '
        + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return minutes + 'm ago';
    if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
    return Math.floor(minutes / 1440) + 'd ago';
  }
  function stat(label, value, { color, estimated = false, pace, title } = {}) {
    const group = node('div');
    if (title) group.title = title;
    const count = node('div', color ? 'ss-n ' + color : 'ss-n',
      (estimated && Number.isFinite(value) ? '~' : '') + compact(value));
    if (Number.isFinite(value) && Number.isFinite(pace) && compact(pace) !== compact(value)) {
      count.append(node('span', 'ss-pace', '↗' + compact(pace)));
    }
    group.append(count, node('div', 'ss-l', label));
    return group;
  }

  const { session, blueprints, missions, collectedTotal } = activity;
  const sessionSection = section('This Session');
  const totals = node('div', 'ss');
  const rates = node('div', 'ss ss-rates');
  const estimated = session.aUECEstimated;
  const basis = estimated ? [
    'Based on listed contract payouts.',
    session.aUECModelled && 'Some payouts are estimated from a fitted reward curve.',
    session.aUECFrom && 'Counted from ' + session.aUECFrom + ' of ' + session.missions + ' contracts.',
  ].filter(Boolean).join(' ') : '';
  totals.append(stat('Contracts', session.missions ?? 0),
    stat('aUEC', session.aUECTotal, { color: 'gold', estimated, title: basis }),
    stat('Blueprints', blueprints.length, { color: 'green' }));
  rates.append(stat('Rep / hr', session.repLastHr, { pace: session.repPace, title: 'Reputation earned in the last 60 minutes.' }),
    stat('aUEC / hr', session.aUECLastHr, { color: 'gold', estimated, pace: session.aUECPace,
      title: 'aUEC in the last 60 minutes. ' + basis }));
  sessionSection.append(totals, rates);

  const blueprintSection = section('Latest Blueprints');
  const gallery = node('div', 'bt-row');
  for (const entry of blueprints) {
    const tile = node('figure', 'bt');
    tile.title = entry.name;
    const art = node('div', 'bt-art');
    const placeholder = node('span', 'bt-none', '◆');
    placeholder.setAttribute('aria-hidden', 'true');
    art.append(placeholder);
    if (entry.image) {
      const image = node('img', 'bt-i');
      image.alt = '';
      image.loading = 'lazy';
      placeholder.hidden = true;
      image.addEventListener('error', () => {
        image.remove();
        placeholder.hidden = false;
      }, { once: true });
      image.src = entry.image;
      art.append(image);
    }
    tile.append(art, node('figcaption', 'bt-n', entry.name), node('span', 'bt-w', timeLabel(entry.at)));
    gallery.append(tile);
  }
  blueprintSection.append(blueprints.length ? gallery : node('div', 'ra-empty', 'No blueprint receipts yet.'));

  const missionSection = section('Latest Missions');
  const history = node('ul', 'ra-list');
  for (const mission of missions) {
    const row = node('li');
    const glyph = node('span', 'ra-glyph', '◆');
    glyph.setAttribute('aria-hidden', 'true');
    row.append(glyph, node('span', 'ra-name', mission.title || 'Mission'));
    if (Number.isFinite(mission.aUEC)) row.append(node('span', 'ra-val', compact(mission.aUEC)));
    row.append(node('span', 'ra-date', timeLabel(mission.at)));
    history.append(row);
  }
  missionSection.append(missions.length ? history : node('div', 'ra-empty', 'No completed missions yet.'));

  const collection = node('footer', 'foot-col-collected');
  const total = Number.isFinite(collectedTotal) ? collectedTotal.toLocaleString() : '—';
  collection.append(node('h3', 'fc-label', 'Total Collected'), node('strong', 'fc-num', total));
  container.append(collection);
}
