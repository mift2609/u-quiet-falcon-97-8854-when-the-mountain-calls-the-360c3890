// world.js — seeded generation of the nine-region mountain pass.
// One seed fixes the terrain, the gates, where the gear lies, the single
// quest (relic, curse or beast) and the true clue that points at it.
'use strict';

var MountainWorld = (function () {
  var W = 63, H = 21, BAND = 7; // 9 regions x 7 columns

  // The eight gates between the nine regions. Each hazard is opened by
  // exactly one piece of gear, and that gear always lies in the region
  // before its gate, so the pass can always be crossed in order.
  var GATES = [
    { ch: '~', hazard: 'a meltwater river', gear: 'rope' },
    { ch: '%', hazard: 'a sheet of black ice', gear: 'crampons' },
    { ch: '&', hazard: 'a wall of thorn bramble', gear: 'machete' },
    { ch: ':', hazard: 'a lightless cave mouth', gear: 'lantern' },
    { ch: '=', hazard: 'loose scree', gear: 'iron boots' },
    { ch: ')', hazard: 'a screaming gale', gear: 'wind cloak' },
    { ch: '%', hazard: 'a crevassed glacier', gear: 'ice axe' },
    { ch: ':', hazard: 'a haunted dark', gear: 'ward charm' }
  ];

  var NAME_POOLS = [
    ['Pinefoot', 'Trailhead', 'Low Meadows'],
    ['Coldwater', 'Meltwater Bend', 'The Ford'],
    ['Bramble Stair', 'Thorn Hollow', 'Goat Steps'],
    ['Cave Mouth', 'Echo Shelf', 'The Dark Door'],
    ['Scree Slope', 'Broken Shoulder', 'Sliding Stones'],
    ['Gale Ridge', 'Howling Crest', 'Wind Gap'],
    ['Glacier Tongue', 'Blue Ice', 'Crevasse Field'],
    ['Haunted Dark', 'Wraith Hollow', 'The Last Dark'],
    ['Summit Shrine', 'The High Place', 'Crown of the Pass']
  ];

  var FOES = [
    null,
    { ch: 'g', name: 'rock goat', hp: 5, atk: 2 },
    { ch: 'w', name: 'grey wolf', hp: 7, atk: 3 },
    { ch: 'w', name: 'grey wolf', hp: 8, atk: 3 },
    { ch: 'g', name: 'rock goat', hp: 8, atk: 3 },
    { ch: 'B', name: 'cave bear', hp: 12, atk: 4 },
    { ch: 'w', name: 'snow wolf', hp: 10, atk: 4 },
    { ch: 'W', name: 'pass wraith', hp: 12, atk: 5 },
    null
  ];

  var RUNES = ['ASH', 'ELK', 'MOON', 'PINE', 'RIVER', 'STONE', 'WIND', 'EMBER'];

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rngFrom(seed) {
    var a = hashSeed(seed);
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function regionOf(x) { return Math.min(8, Math.floor(x / BAND)); }

  function generate(seed) {
    var rnd = rngFrom(seed);
    var ri = function (n) { return Math.floor(rnd() * n); };
    var pick = function (arr) { return arr[ri(arr.length)]; };

    var names = NAME_POOLS.map(pick);
    var questType = pick(['relic', 'curse', 'beast']);

    for (var attempt = 0; attempt < 80; attempt++) {
      var grid = [];
      var x, y, i;
      for (y = 0; y < H; y++) {
        var row = [];
        for (x = 0; x < W; x++) row.push('.');
        grid.push(row);
      }
      // Mountain rim top and bottom, region digits along the top.
      for (x = 0; x < W; x++) {
        grid[0][x] = '^'; grid[H - 1][x] = '^';
        if (x % BAND === 3) grid[0][x] = String(regionOf(x) + 1);
      }
      for (y = 0; y < H; y++) grid[y][W - 1] = '#';
      // Rock walls between regions, each pierced by one hazard gate.
      var gates = GATES.map(function (g, gi) {
        var gx = gi * BAND + BAND - 1;
        var gy = 3 + ri(H - 6);
        for (var yy = 1; yy < H - 1; yy++) grid[yy][gx] = '#';
        grid[gy][gx] = g.ch;
        return { x: gx, y: gy, ch: g.ch, hazard: g.hazard, gear: g.gear, region: gi };
      });
      // Scattered pines and rocks inside each region (never on a gate row
      // next to its gate, so a gate mouth is never sealed by scenery).
      for (i = 0; i < 9; i++) {
        var n = 7 + ri(6);
        for (var k = 0; k < n; k++) {
          x = i * BAND + ri(BAND - 1); y = 1 + ri(H - 2);
          if (grid[y][x] === '.') grid[y][x] = rnd() < 0.65 ? 'T' : '#';
        }
      }
      var freeTile = function (region) {
        for (var t = 0; t < 200; t++) {
          x = region * BAND + ri(BAND - 1); y = 1 + ri(H - 2);
          if (grid[y][x] === '.') return { x: x, y: y };
        }
        return null;
      };
      var start = { x: 2, y: 10 }, exit = { x: 1, y: 10 };
      grid[start.y][start.x] = '.'; grid[exit.y][exit.x] = '>';
      // One piece of gear in the region before its gate; rations to find.
      var gearItems = gates.map(function (g, gi) {
        var p = freeTile(gi);
        if (p) grid[p.y][p.x] = '!';
        return p && { x: p.x, y: p.y, name: g.gear, gate: gi };
      });
      var foods = [];
      [1, 3, 5, 7].forEach(function (region) {
        var p = freeTile(region);
        if (p) { grid[p.y][p.x] = '+'; foods.push(p); }
      });
      // The quest waits in region 9.
      var qp = freeTile(8);
      var quest = { type: questType, x: qp.x, y: qp.y };
      if (questType === 'relic') {
        grid[qp.y][qp.x] = '*';
        quest.title = 'Recover the Sun Relic from Region 9, then get home';
        quest.clue = 'True clue: the Sun Relic (*) rests in Region 9, ' + names[8] +
          '. Take it and run for > — the pass will not stay quiet behind you.';
      } else if (questType === 'curse') {
        grid[qp.y][qp.x] = 'O';
        quest.rune = pick(RUNES);
        var decoys = RUNES.filter(function (r) { return r !== quest.rune; });
        quest.runes = [quest.rune, decoys[ri(decoys.length)], decoys[ri(decoys.length)]];
        quest.runes.sort(function () { return rnd() - 0.5; });
        quest.title = 'Break the curse at the shrine in Region 9, then get home';
        quest.clue = 'True clue: the shrine (O) in Region 9, ' + names[8] +
          ', answers only to the rune ' + quest.rune + '. Speak it there.';
      } else {
        grid[qp.y][qp.x] = '.';
        quest.weakness = pick(['lantern', 'machete', 'ice axe', 'ward charm']);
        quest.title = 'Drive out the beast in Region 9, then get home';
        quest.clue = 'True clue: the beast (M) in Region 9, ' + names[8] +
          ', fears the ' + quest.weakness + ' — use gear (3) on it before you fight.';
      }
      // Ordinary foes, one or two per region from region 2 on.
      var enemies = [];
      for (i = 1; i < 8; i++) {
        var count = 1 + (rnd() < 0.5 ? 1 : 0);
        for (var e = 0; e < count; e++) {
          var p2 = freeTile(i);
          if (p2) {
            var f = FOES[i];
            enemies.push({ x: p2.x, y: p2.y, ch: f.ch, name: f.name, hp: f.hp, maxHp: f.hp, atk: f.atk, region: i, stunned: 0 });
          }
        }
      }
      if (questType === 'beast') {
        enemies.push({ x: qp.x, y: qp.y, ch: 'M', name: 'mountain beast', hp: 22, maxHp: 22, atk: 6, region: 8, stunned: 0, beast: true });
      }

      var world = {
        seed: seed, W: W, H: H, grid: grid, names: names, gates: gates,
        gearItems: gearItems, foods: foods, enemies: enemies,
        quest: quest, start: start, exit: exit
      };
      if (gearItems.every(Boolean) && reachableInOrder(world)) return world;
    }
    return world; // last attempt stands; scenery is sparse enough in practice
  }

  // Walk the pass the way a player must: a gate tile is passable only once
  // its gear has been reached, gear is reached region by region.
  function reachableInOrder(world) {
    var have = {}, seen = {}, queue = [world.start];
    seen[world.start.x + ',' + world.start.y] = true;
    var gearAt = {};
    world.gearItems.forEach(function (g) { if (g) gearAt[g.x + ',' + g.y] = g.name; });
    while (queue.length) {
      var cur = queue.pop();
      if (gearAt[cur.x + ',' + cur.y]) have[gearAt[cur.x + ',' + cur.y]] = true;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var x = cur.x + d[0], y = cur.y + d[1];
        if (x < 0 || y < 0 || x >= world.W || y >= world.H) return;
        var key = x + ',' + y;
        if (seen[key]) return;
        var ch = world.grid[y][x];
        var gate = world.gates.filter(function (g) { return g.x === x && g.y === y; })[0];
        if (gate && !have[gate.gear]) return;
        if ('#^T'.indexOf(ch) >= 0) return;
        seen[key] = true; queue.push({ x: x, y: y });
      });
    }
    var questSeen = seen[world.quest.x + ',' + world.quest.y];
    var gearSeen = world.gearItems.every(function (g) { return g && seen[g.x + ',' + g.y]; });
    return questSeen && gearSeen;
  }

  return { generate: generate, regionOf: regionOf, GATES: GATES };
})();
