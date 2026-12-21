// Procedural neon city: a road grid with building blocks between the roads.
// Deterministic seed so the city is the same every visit (learn the shortcuts!).
(function () {
  var WORLD = 2700;          // world is WORLD x WORLD pixels
  var BLOCK = 300;           // distance between road centrelines
  var ROAD = 104;            // road width

  // small seeded RNG (mulberry32) — same city for everyone
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var rand = rng(20261221);
  var buildings = [];
  var palette = ["#23234d", "#2a2350", "#1d2a52", "#33224d", "#1f3a4d", "#2d1f45"];
  var neon = ["#ff4fd8", "#37f2c8", "#37b6f2", "#ffd94d", "#9d6bff", "#ff7a59"];

  for (var bx = 0; bx < WORLD / BLOCK; bx++) {
    for (var by = 0; by < WORLD / BLOCK; by++) {
      // each block holds 1 big tower or 4 smaller buildings, with alleys
      var x0 = bx * BLOCK + ROAD / 2 + 14, y0 = by * BLOCK + ROAD / 2 + 14;
      var size = BLOCK - ROAD - 28;
      var cells = rand() < 0.4 ? [[0, 0, 1, 1]] : [[0, 0, .48, .48], [.52, 0, .48, .48], [0, .52, .48, .48], [.52, .52, .48, .48]];
      cells.forEach(function (c) {
        var w = size * c[2], h = size * c[3];
        var windows = [];
        for (var i = 0; i < 26; i++) windows.push([rand(), rand(), rand() < 0.75]);
        buildings.push({
          x: x0 + size * c[0], y: y0 + size * c[1], w: w, h: h,
          color: palette[(rand() * palette.length) | 0],
          neon: neon[(rand() * neon.length) | 0],
          windows: windows
        });
      });
    }
  }

  function isRoad(x, y) {
    var mx = ((x % BLOCK) + BLOCK) % BLOCK, my = ((y % BLOCK) + BLOCK) % BLOCK;
    return mx < ROAD / 2 || mx > BLOCK - ROAD / 2 || my < ROAD / 2 || my > BLOCK - ROAD / 2;
  }

  // nearest road centreline coordinate (roads sit on multiples of BLOCK)
  function snapRoad(v) { return Math.round(v / BLOCK) * BLOCK; }

  function randomRoadPoint() {
    var vertical = rand() < 0.5;
    var line = (1 + ((rand() * (WORLD / BLOCK - 1)) | 0)) * BLOCK;
    var along = 120 + rand() * (WORLD - 240);
    return vertical ? { x: line, y: along } : { x: along, y: line };
  }

  window.City = {
    WORLD: WORLD, BLOCK: BLOCK, ROAD: ROAD,
    buildings: buildings, isRoad: isRoad, snapRoad: snapRoad,
    randomRoadPoint: randomRoadPoint, rand: rand
  };
})();
