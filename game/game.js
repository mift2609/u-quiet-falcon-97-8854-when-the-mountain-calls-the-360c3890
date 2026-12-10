// game.js — turns, encounters and rendering for When the Mountain Calls.
// The world itself (terrain, gates, gear, quest, clue) comes from world.js;
// this file owns the run: movement, tactical encounters, the changed pass
// on the way back, death, and the outcome report.
'use strict';

(function () {
  var params = new URLSearchParams(location.search);
  var els = {};
  ['map', 'log', 'banner', 'overlay'].forEach(function (id) { els[id] = document.getElementById(id); });
  ['seed', 'region', 'quest', 'clue', 'gear', 'gate', 'stats'].forEach(function (id) {
    els[id] = document.getElementById('p-' + id);
  });

  var S = null; // run state

  function newRun(seed) {
    var world = MountainWorld.generate(seed);
    S = {
      seed: seed, world: world, mode: 'play',
      player: { x: world.start.x, y: world.start.y, hp: 20, maxHp: 20, food: 12 },
      gear: [], turns: 0, kills: 0, visited: {}, log: [],
      objectiveDone: false, changed: false, encounter: null, outcome: null
    };
    S.visited[0] = true;
    say('You shoulder your pack in Region 1, ' + world.names[0] + '. The mountain is calling.');
    say(world.quest.clue);
    render();
  }

  function say(msg) { S.log.push(msg); if (S.log.length > 3) S.log.shift(); }
  function region() { return MountainWorld.regionOf(S.player.x); }
  function hasGear(name) { return S.gear.indexOf(name) >= 0; }
  function tileAt(x, y) { return S.world.grid[y][x]; }
  function enemyAt(x, y) {
    return S.world.enemies.filter(function (e) { return e.hp > 0 && e.x === x && e.y === y; })[0] || null;
  }
  function gateAt(x, y) {
    return S.world.gates.filter(function (g) { return g.x === x && g.y === y; })[0] || null;
  }

  // ---- movement ----------------------------------------------------------
  function tryMove(dx, dy) {
    if (S.mode !== 'play') return;
    var nx = S.player.x + dx, ny = S.player.y + dy;
    if (nx < 0 || ny < 0 || nx >= S.world.W || ny >= S.world.H) return;
    var foe = enemyAt(nx, ny);
    if (foe) { openEncounter(foe); render(); return; }
    var gate = gateAt(nx, ny);
    if (gate && !hasGear(gate.gear)) {
      say('<b>Blocked:</b> ' + gate.hazard + ' (' + gate.ch + ') bars Region ' + (gate.region + 2) +
        '. You need the <b>' + gate.gear + '</b> — look for ! in Region ' + (gate.region + 1) + '.');
      render(); return;
    }
    var ch = tileAt(nx, ny);
    if ('#^TX'.indexOf(ch) >= 0) {
      say(ch === 'X' ? 'Avalanche debris. No way through.' : 'Rock and pine. No way through.');
      render(); return;
    }
    S.player.x = nx; S.player.y = ny;
    S.visited[region()] = true;
    if (gate) say('The ' + gate.gear + ' gets you past ' + gate.hazard + '. Region ' + (region() + 1) + ': ' + S.world.names[region()] + '.');
    if (ch === 's') { S.player.food = Math.max(0, S.player.food - 1); say('A snowdrift swallows your legs. It costs food to push through.'); }
    onEnterTile(ch);
    if (S.mode === 'play') endTurn();
    render();
  }

  function onEnterTile(ch) {
    var p = S.player, w = S.world;
    if (ch === '!') {
      var item = w.gearItems.filter(function (g) { return g && g.x === p.x && g.y === p.y; })[0];
      if (item && !hasGear(item.name)) {
        S.gear.push(item.name); w.grid[p.y][p.x] = '.';
        var gate = w.gates[item.gate];
        say('<b>Gear found: ' + item.name + '.</b> It opens ' + gate.hazard +
          ' (' + gate.ch + ') into Region ' + (item.gate + 2) + '.');
      }
    } else if (ch === '+') {
      p.food += 3; w.grid[p.y][p.x] = '.';
      say('Rations (+3 food). The pass is kinder than it looks.');
    } else if (ch === '*' && w.quest.type === 'relic' && !S.objectiveDone) {
      w.grid[p.y][p.x] = '.';
      completeObjective('You lift the Sun Relic. Somewhere above, snow begins to move.');
    } else if (ch === 'O' && w.quest.type === 'curse' && !S.objectiveDone) {
      S.mode = 'shrine';
      say('The shrine hums. Three runes are carved here; your clue named the true one.');
    } else if (ch === '>') {
      if (S.objectiveDone) endRun(true, 'You come down out of the storm, quest done, and the pass lets you go.');
      else say('The way home (>). Your quest is unfinished — the mountain is still calling.');
    }
  }

  function endTurn() {
    S.turns++;
    if (S.turns % 14 === 0) {
      S.player.food--;
      if (S.player.food < 0) { S.player.food = 0; hurt(1, 'hunger'); say('You are starving. Find rations (+) or throw less food at wolves.'); }
    }
    // Foes drift toward you inside their region; adjacency starts a fight
    // you get to choose how to handle.
    var p = S.player;
    for (var i = 0; i < S.world.enemies.length; i++) {
      var e = S.world.enemies[i];
      if (e.hp <= 0) continue;
      if (e.stunned > 0) { e.stunned--; continue; }
      var dist = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
      if (dist === 1) { openEncounter(e); return; }
      if (dist <= 6 && MountainWorld.regionOf(e.x) === region()) {
        var dx = Math.sign(p.x - e.x), dy = Math.sign(p.y - e.y);
        var steps = Math.abs(p.x - e.x) >= Math.abs(p.y - e.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        for (var s = 0; s < steps.length; s++) {
          var nx = e.x + steps[s][0], ny = e.y + steps[s][1];
          if (nx === p.x && ny === p.y) continue;
          if ('#^TX!+*>O~%&:=)'.indexOf(tileAt(nx, ny)) >= 0) continue;
          if (enemyAt(nx, ny)) continue;
          e.x = nx; e.y = ny; break;
        }
        if (Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1) { openEncounter(e); return; }
      }
    }
    // Stepping next to a foe also opens the encounter.
    var near = S.world.enemies.filter(function (e) {
      return e.hp > 0 && e.stunned === 0 &&
        Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1;
    })[0];
    if (near) openEncounter(near);
  }

  function hurt(n, cause) {
    S.player.hp -= n;
    if (S.player.hp <= 0) endRun(false, 'Killed by ' + cause + ' in Region ' + (region() + 1) + ', ' + S.world.names[region()] + '.');
  }

  // ---- encounters: the tactical choice -----------------------------------
  function fightDamage() { return 3 + Math.floor(S.gear.length / 2); }
  function gearOption(e) {
    if (e.beast && hasGear(S.world.quest.weakness))
      return { name: S.world.quest.weakness, text: 'the clue was true: it blinds the beast, 8 damage and it reels (stunned)' };
    if (hasGear('lantern')) return { name: 'lantern', text: 'flare the lantern in its eyes: stunned 3 turns, slip away free' };
    if (hasGear('rope')) return { name: 'rope', text: 'snare it with the rope: stunned 3 turns, slip away free' };
    if (hasGear('machete')) return { name: 'machete', text: 'hack with the machete: 6 damage, no reply' };
    if (S.gear.length) return { name: S.gear[0], text: 'wave the ' + S.gear[0] + ' at it: stunned 2 turns' };
    return null;
  }

  function openEncounter(e) {
    if (S.mode === 'end') return;
    S.mode = 'encounter'; S.encounter = e;
    say('<b>Encounter:</b> a ' + e.name + ' (' + e.ch + ') is on you. Choose — every option costs something.');
  }

  function closeEncounter() { S.mode = 'play'; S.encounter = null; }

  function encounterChoice(n) {
    var e = S.encounter, p = S.player;
    if (!e) return;
    if (n === 1) { // fight
      var dmg = fightDamage() + Math.floor(Math.random() * 3);
      e.hp -= dmg;
      say('You hit the ' + e.name + ' for ' + dmg + '.');
      if (e.hp <= 0) { killFoe(e); closeEncounter(); }
      else {
        var back = Math.max(1, e.atk - Math.floor(Math.random() * 2));
        say('It hits back for ' + back + '.');
        hurt(back, 'the ' + e.name);
        if (S.mode !== 'end') S.mode = 'encounter';
      }
    } else if (n === 2) { // flee
      var chance = 0.65 + (hasGear('wind cloak') ? 0.2 : 0);
      if (Math.random() < chance) {
        e.stunned = 2;
        var dx = Math.sign(p.x - e.x) || 1, dy = Math.sign(p.y - e.y);
        [[dx, dy], [dx, 0], [0, dy], [-dy, dx]].forEach(function (d) {
          var nx = p.x + d[0], ny = p.y + d[1];
          if (nx >= 0 && ny >= 0 && nx < S.world.W && ny < S.world.H &&
              '#^TX'.indexOf(tileAt(nx, ny)) < 0 && !enemyAt(nx, ny) && !gateAt(nx, ny)) {
            p.x = nx; p.y = ny;
          }
        });
        say('You break away. It loses your scent in the wind.');
        closeEncounter();
      } else {
        say('No escape — it is faster on this ground.');
        hurt(e.atk, 'the ' + e.name);
        if (S.mode !== 'end') S.mode = 'encounter';
      }
    } else if (n === 3) { // use gear
      var opt = gearOption(e);
      if (!opt) { say('You carry no gear to use. Fight, flee, or feed it.'); render(); return; }
      if (e.beast && opt.name === S.world.quest.weakness) {
        e.hp -= 8; e.stunned = 3;
        say('The ' + opt.name + ' does what the clue promised: the beast reels, blinded (-8 HP, stunned).');
        if (e.hp <= 0) killFoe(e);
      } else if (opt.name === 'machete') {
        e.hp -= 6; say('The machete bites deep (-6 HP). No reply.');
        if (e.hp <= 0) killFoe(e);
      } else {
        e.stunned = 3;
        say('The ' + opt.name + ' buys you room: the ' + e.name + ' is stunned 3 turns.');
      }
      closeEncounter();
    } else if (n === 4) { // throw food
      if (p.food <= 0) { say('No food to throw.'); render(); return; }
      p.food--;
      if (e.beast) {
        say('The beast eats your ration and stays. Some hungers are not for food. (-1 food)');
        S.mode = 'encounter';
      } else {
        e.hp = 0;
        say('You throw a ration. The ' + e.name + ' chooses dinner over you and is gone. (-1 food)');
        closeEncounter();
      }
    }
    S.turns++;
    render();
  }

  function killFoe(e) {
    e.hp = 0; S.kills++;
    say('The ' + e.name + ' is down.');
    if (e.beast && !S.objectiveDone)
      completeObjective('The beast breaks and flees over the ridge. The pass exhales — then the storm arrives.');
  }

  function shrineChoice(n) {
    var rune = S.world.quest.runes[n - 1];
    if (!rune) return;
    if (rune === S.world.quest.rune) {
      S.mode = 'play';
      completeObjective('You speak ' + rune + '. The curse cracks like lake ice.');
    } else {
      say('Wrong rune. The shrine bites back (-4 HP). Your clue named the true one.');
      hurt(4, 'the shrine curse');
      if (S.mode !== 'end') S.mode = 'shrine';
    }
    render();
  }

  // ---- the changed pass ----------------------------------------------------
  function completeObjective(msg) {
    S.objectiveDone = true;
    say('<b>Quest done.</b> ' + msg);
    applyPassChange();
  }

  function applyPassChange() {
    S.changed = true;
    var w = S.world, p = S.player;
    // Storm drifts and avalanche debris, placed only where the way home
    // stays open: the return is harder, never impossible.
    var tries = 0;
    while (tries++ < 185) {
      var x = 1 + Math.floor(Math.random() * (w.W - 2));
      var y = 1 + Math.floor(Math.random() * (w.H - 2));
      if (w.grid[y][x] !== '.' || (x === p.x && y === p.y)) continue;
      var ch = Math.random() < 0.35 ? 'X' : 's';
      w.grid[y][x] = ch;
      if (ch === 'X' && !wayHomeOpen()) w.grid[y][x] = '.';
    }
    // The storm drives new foes down into the lower regions.
    var kinds = [
      { ch: 'w', name: 'storm wolf', hp: 9, atk: 4 },
      { ch: 'W', name: 'pass wraith', hp: 11, atk: 5 },
      { ch: 'g', name: 'panicked goat', hp: 7, atk: 3 }
    ];
    for (var r = 1; r < 8; r++) {
      for (var t = 0; t < 60; t++) {
        var fx = r * 7 + Math.floor(Math.random() * 6), fy = 1 + Math.floor(Math.random() * (w.H - 2));
        if (w.grid[fy][fx] === '.' && !enemyAt(fx, fy)) {
          var k = kinds[r % kinds.length];
          w.enemies.push({ x: fx, y: fy, ch: k.ch, name: k.name, hp: k.hp, maxHp: k.hp, atk: k.atk, region: r, stunned: 0 });
          break;
        }
      }
    }
    say('<b>THE PASS HAS CHANGED:</b> storm, drifts (s), avalanche (X), new foes. Get back to &gt; in Region 1.');
  }

  function wayHomeOpen() {
    var w = S.world, seen = {}, queue = [{ x: S.player.x, y: S.player.y }];
    seen[S.player.x + ',' + S.player.y] = true;
    while (queue.length) {
      var cur = queue.pop();
      if (cur.x === w.exit.x && cur.y === w.exit.y) return true;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var x = cur.x + d[0], y = cur.y + d[1];
        if (x < 0 || y < 0 || x >= w.W || y >= w.H || seen[x + ',' + y]) return;
        if ('#^TX'.indexOf(w.grid[y][x]) >= 0) return;
        var g = gateAt(x, y);
        if (g && !hasGear(g.gear)) return;
        seen[x + ',' + y] = true; queue.push({ x: x, y: y });
      });
    }
    return false;
  }

  function endRun(won, text) {
    S.mode = 'end';
    S.outcome = { won: won, text: text };
  }

  // ---- rendering -----------------------------------------------------------
  var CLASSES = {
    '@': 'at', '!': 'gear', '*': 'quest', 'O': 'quest', '>': 'exit',
    '~': 'haz', '%': 'haz', '&': 'haz', ':': 'haz', '=': 'haz', ')': 'haz',
    '+': 'food', 'T': 'tree', '#': 'rock', '^': 'rock', 's': 'snow', 'X': 'snow',
    '.': 'floor', 'w': 'foe', 'g': 'foe', 'B': 'foe', 'W': 'foe', 'M': 'foe'
  };

  function render() {
    var w = S.world, p = S.player, html = '';
    for (var y = 0; y < w.H; y++) {
      for (var x = 0; x < w.W; x++) {
        var ch = w.grid[y][x];
        var foe = enemyAt(x, y);
        if (foe) ch = foe.ch;
        if (x === p.x && y === p.y) ch = '@';
        var cls = /[1-9]/.test(ch) ? 'digit' : (CLASSES[ch] || 'floor');
        html += '<span class="' + cls + '">' + (ch === '&' ? '&amp;' : ch) + '</span>';
      }
      html += '\n';
    }
    els.map.innerHTML = html;
    els.log.innerHTML = S.log.join('<br>');
    els.banner.textContent = S.changed
      ? 'THE PASS HAS CHANGED — storm and avalanche. Get home to > in Region 1.'
      : 'REGION ' + (region() + 1) + ' / 9 — ' + w.names[region()].toUpperCase();
    els.banner.className = S.changed ? 'changed' : '';

    els.seed.textContent = S.seed;
    els.region.textContent = (region() + 1) + ' of 9 — ' + w.names[region()] +
      (S.changed ? ' (changed)' : '');
    els.quest.textContent = w.quest.title + (S.objectiveDone ? ' [DONE — get home]' : '');
    els.clue.textContent = w.quest.clue.replace('True clue: ', '');
    els.gear.textContent = S.gear.length ? S.gear.join(', ') : 'none yet — find !';
    if (S.objectiveDone) els.gate.textContent = 'way home: > in Region 1, through the changed pass';
    else if (region() < 8) {
      var g = w.gates[region()];
      els.gate.textContent = 'Region ' + (region() + 1) + ' -> ' + (region() + 2) + ': ' + g.hazard +
        ' (' + g.ch + ') needs ' + g.gear + (hasGear(g.gear) ? ' — you carry it' : ' — find ! here');
    } else els.gate.textContent = 'the high place — your quest is here';
    els.stats.textContent = p.hp + '/' + p.maxHp + ' HP · ' + p.food + ' food · ' + S.turns + ' turns';

    renderOverlay();
  }

  function renderOverlay() {
    var o = els.overlay, p = S.player;
    if (S.mode === 'encounter' && S.encounter) {
      var e = S.encounter, opt = gearOption(e);
      o.hidden = false;
      o.innerHTML = '<h2>ENCOUNTER — ' + e.name.toUpperCase() + ' (' + e.ch + ')</h2>' +
        '<p>Its HP <b>' + e.hp + '/' + e.maxHp + '</b>, attack <b>' + e.atk + '</b>. ' +
        'You: <b>' + p.hp + ' HP</b>, ' + p.food + ' food, gear: ' + (S.gear.join(', ') || 'none') + '.</p>' +
        '<p class="choice"><b>1 Fight</b> — deal ~' + fightDamage() + '–' + (fightDamage() + 2) +
        ', it replies for ~' + Math.max(1, e.atk - 1) + '–' + e.atk + ' if it lives.</p>' +
        '<p class="choice"><b>2 Flee</b> — ' + Math.round((0.65 + (hasGear('wind cloak') ? 0.2 : 0)) * 100) +
        '% to break away; fail and it hits you for ' + e.atk + '.</p>' +
        '<p class="choice"><b>3 Use gear</b> — ' + (opt ? opt.name + ': ' + opt.text : 'you carry no gear yet') + '.</p>' +
        '<p class="choice"><b>4 Throw food</b> — lose 1 of ' + p.food + ' food; it eats instead of fighting' +
        (e.beast ? ' (the beast will not be bought off)' : '') + '.</p>';
    } else if (S.mode === 'shrine') {
      o.hidden = false;
      o.innerHTML = '<h2>THE SHRINE (O)</h2><p>Three runes. Your clue named the true one — ' +
        'a wrong word costs 4 HP.</p>' + S.world.quest.runes.map(function (r, i) {
          return '<p class="choice"><b>' + (i + 1) + '</b> Speak ' + r + '</p>';
        }).join('');
    } else if (S.mode === 'end' && S.outcome) {
      o.hidden = false;
      var visitedCount = Object.keys(S.visited).length;
      o.innerHTML = '<h2>' + (S.outcome.won ? 'YOU CAME HOME' : 'RUN ENDED — YOU DIED') + '</h2>' +
        '<p>' + S.outcome.text + '</p>' +
        '<p class="dim">Outcome report — seed ' + S.seed + ' · quest: ' + S.world.quest.type +
        (S.objectiveDone ? ' (done)' : ' (unfinished)') + ' · regions seen ' + visitedCount + '/9' +
        ' · gear carried ' + S.gear.length + '/8 · foes down ' + S.kills +
        ' · ' + S.turns + ' turns · ' + Math.max(0, p.hp) + ' HP, ' + p.food + ' food left.</p>' +
        '<p><b>R</b> run this seed again &nbsp; <b>N</b> a new seed, a new mountain</p>';
    } else {
      o.hidden = true; o.innerHTML = '';
    }
  }

  // ---- input -----------------------------------------------------------------
  document.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(k) >= 0) ev.preventDefault();
    if (k === 'r' || k === 'R') { newRun(S.seed); return; }
    if (k === 'n' || k === 'N') { newRun(randomSeed()); return; }
    if (S.mode === 'encounter' && '1234'.indexOf(k) >= 0) { encounterChoice(Number(k)); return; }
    if (S.mode === 'shrine' && '123'.indexOf(k) >= 0) { shrineChoice(Number(k)); return; }
    if (S.mode !== 'play') return;
    var moves = {
      ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
      k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0]
    };
    if (moves[k]) tryMove(moves[k][0], moves[k][1]);
    else if (k === '.') { endTurn(); render(); }
  });

  function randomSeed() {
    var words = ['pine', 'ember', 'glacier', 'wolf', 'summit', 'storm', 'relic', 'goat'];
    return words[Math.floor(Math.random() * words.length)] + '-' + (100 + Math.floor(Math.random() * 900));
  }

  // ---- screenshot states (real game states, set up deterministically) --------
  function giveGearUpTo(regionIdx) {
    S.world.gates.forEach(function (g) {
      if (g.region <= regionIdx && !hasGear(g.gear)) S.gear.push(g.gear);
    });
    S.world.gearItems.forEach(function (g) {
      if (g && hasGear(g.name)) S.world.grid[g.y][g.x] = '.';
    });
  }
  function placePlayer(regionIdx) {
    for (var y = 2; y < S.world.H - 2; y++) {
      var x = regionIdx * 7 + 2;
      if (S.world.grid[y][x] === '.' && !enemyAt(x, y)) {
        S.player.x = x; S.player.y = y; S.visited[regionIdx] = true; return;
      }
    }
  }
  function shotSetup(kind) {
    if (kind === 'cover') {
      giveGearUpTo(1); placePlayer(2);
      S.visited = { 0: true, 1: true, 2: true }; S.turns = 41;
      say('Two gates behind you, seven regions ahead. Gear opens the way; the clue tells the truth.');
    } else if (kind === 'encounter') {
      giveGearUpTo(3); placePlayer(4);
      S.visited = { 0: true, 1: true, 2: true, 3: true, 4: true }; S.turns = 88;
      var foe = S.world.enemies.filter(function (e) { return !e.beast; })[0];
      foe.x = S.player.x + 1; foe.y = S.player.y; foe.name = 'grey wolf'; foe.ch = 'w';
      foe.hp = foe.maxHp = 8; foe.atk = 3;
      if (S.world.grid[foe.y][foe.x] !== '.') S.world.grid[foe.y][foe.x] = '.';
      openEncounter(foe);
    } else if (kind === 'changed') {
      giveGearUpTo(7); placePlayer(5);
      S.visited = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true, 8: true };
      S.turns = 203; S.player.hp = 13; S.player.food = 6;
      if (S.world.grid[S.world.quest.y][S.world.quest.x] === '*')
        S.world.grid[S.world.quest.y][S.world.quest.x] = '.';
      S.objectiveDone = true; applyPassChange();
    } else if (kind === 'end') {
      giveGearUpTo(5); placePlayer(6);
      S.visited = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true };
      S.turns = 154; S.kills = 3; S.player.hp = 0; S.player.food = 4;
      endRun(false, 'Killed by the cave bear in Region 7, ' + S.world.names[6] + '. The mountain keeps the quest.');
    }
    render();
  }

  newRun(params.get('seed') || randomSeed());
  if (params.get('shot')) shotSetup(params.get('shot'));
})();
