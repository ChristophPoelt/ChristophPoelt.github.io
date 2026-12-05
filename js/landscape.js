(function () {
  "use strict";

  var canvas = document.getElementById("land");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  var stage = canvas.parentElement;
  var smoothBtn = document.getElementById("mode-smooth");
  var ruggedBtn = document.getElementById("mode-rugged");
  var regenBtn = document.getElementById("mode-new");
  if (!smoothBtn || !ruggedBtn || !regenBtn) return;

  var COLS = 120;
  var ROWS = 78;
  var field = new Float32Array(COLS * ROWS);
  var heat = document.createElement("canvas");
  heat.width = COLS;
  heat.height = ROWS;
  var heatCtx = heat.getContext("2d", { alpha: false });

  var rugged = false;
  var seed = 20250731;
  var walkers = [];
  var contour = null;
  var contourW = 0;
  var contourH = 0;
  var cursor = null;
  var keys = false;
  var raf = 0;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var SEGMENTS = [
    [],
    [[3, 0]],
    [[0, 1]],
    [[3, 1]],
    [[1, 2]],
    [[3, 0], [1, 2]],
    [[0, 2]],
    [[3, 2]],
    [[2, 3]],
    [[0, 2]],
    [[0, 1], [2, 3]],
    [[1, 2]],
    [[3, 1]],
    [[0, 1]],
    [[3, 0]],
    []
  ];

  function rand(n) {
    n = (n + 0x6d2b79f5) | 0;
    var t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return [(t ^ (t >>> 14)) >>> 0, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
  }

  function generate(nextSeed) {
    seed = nextSeed >>> 0;
    var state = seed || 1;
    var blobs = [];
    var count = rugged ? 26 : 5;
    var i;
    for (i = 0; i < count; i++) {
      var rx = rand(state);
      state = rx[0];
      var ry = rand(state);
      state = ry[0];
      var ra = rand(state);
      state = ra[0];
      var rs = rand(state);
      state = rs[0];
      blobs.push({
        x: 0.08 + rx[1] * 0.84,
        y: 0.08 + ry[1] * 0.84,
        amp: 0.55 + ra[1] * 0.9,
        sigma: rugged ? 0.03 + rs[1] * 0.038 : 0.11 + rs[1] * 0.09
      });
    }
    if (rugged) {
      for (i = 0; i < 3; i++) {
        var bx = rand(state);
        state = bx[0];
        var by = rand(state);
        state = by[0];
        var ba = rand(state);
        state = ba[0];
        blobs.push({
          x: bx[1],
          y: by[1],
          amp: 0.4 + ba[1] * 0.35,
          sigma: 0.14
        });
      }
    }

    var min = Infinity;
    var max = -Infinity;
    var j;
    for (j = 0; j < ROWS; j++) {
      for (i = 0; i < COLS; i++) {
        var x = i / (COLS - 1);
        var y = j / (ROWS - 1);
        var v = 0;
        var b;
        for (b = 0; b < blobs.length; b++) {
          var dx = x - blobs[b].x;
          var dy = y - blobs[b].y;
          var s = blobs[b].sigma;
          v += blobs[b].amp * Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
        }
        field[j * COLS + i] = v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    var span = max - min || 1;
    for (i = 0; i < field.length; i++) field[i] = (field[i] - min) / span;

    var img = heatCtx.createImageData(COLS, ROWS);
    var data = img.data;
    for (i = 0; i < field.length; i++) {
      var g = 250 - Math.round(field[i] * 205);
      var o = i * 4;
      data[o] = data[o + 1] = data[o + 2] = g;
      data[o + 3] = 255;
    }
    heatCtx.putImageData(img, 0, 0);
    walkers = [];
    contour = null;
    draw();
  }

  function edgePoint(edge, i, j, sx, sy, level, v00, v10, v01, v11) {
    function mix(va, vb, ax, ay, bx, by) {
      var t = (level - va) / (vb - va || 1e-6);
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
    var x0 = i * sx;
    var x1 = (i + 1) * sx;
    var y0 = j * sy;
    var y1 = (j + 1) * sy;
    if (edge === 0) return mix(v00, v10, x0, y0, x1, y0);
    if (edge === 1) return mix(v10, v11, x1, y0, x1, y1);
    if (edge === 2) return mix(v01, v11, x0, y1, x1, y1);
    return mix(v00, v01, x0, y0, x0, y1);
  }

  function buildContours(w, h) {
    var path = new Path2D();
    var levels = [0.32, 0.46, 0.6, 0.73, 0.84, 0.93];
    var sx = w / (COLS - 1);
    var sy = h / (ROWS - 1);
    var L, j, i, level, v00, v10, v01, v11, bits, segs, s, a, b;
    for (L = 0; L < levels.length; L++) {
      level = levels[L];
      for (j = 0; j < ROWS - 1; j++) {
        for (i = 0; i < COLS - 1; i++) {
          v00 = field[j * COLS + i];
          v10 = field[j * COLS + i + 1];
          v01 = field[(j + 1) * COLS + i];
          v11 = field[(j + 1) * COLS + i + 1];
          bits = (v00 >= level ? 1 : 0) | (v10 >= level ? 2 : 0) | (v11 >= level ? 4 : 0) | (v01 >= level ? 8 : 0);
          segs = SEGMENTS[bits];
          for (s = 0; s < segs.length; s++) {
            a = edgePoint(segs[s][0], i, j, sx, sy, level, v00, v10, v01, v11);
            b = edgePoint(segs[s][1], i, j, sx, sy, level, v00, v10, v01, v11);
            path.moveTo(a[0], a[1]);
            path.lineTo(b[0], b[1]);
          }
        }
      }
    }
    contour = path;
    contourW = w;
    contourH = h;
  }

  function cellXY(i, j, w, h) {
    return [(i + 0.5) * (w / COLS), (j + 0.5) * (h / ROWS)];
  }

  function drawWalker(walker, w, h) {
    var n = walker.shown;
    if (n < 1) return;
    var k, p;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (k = 0; k < n; k++) {
      p = cellXY(walker.path[k][0], walker.path[k][1], w, h);
      if (k === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(3.5, w / 280);
    ctx.stroke();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = Math.max(1.4, w / 620);
    ctx.stroke();

    var start = cellXY(walker.path[0][0], walker.path[0][1], w, h);
    var head = cellXY(walker.path[n - 1][0], walker.path[n - 1][1], w, h);
    var r = Math.max(3.2, w / 220);
    ctx.beginPath();
    ctx.arc(start[0], start[1], r, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, w / 800);
    ctx.strokeStyle = "#000";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(head[0], head[1], r * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = "#000";
    ctx.fill();
  }

  function draw() {
    var w = canvas.width;
    var h = canvas.height;
    if (w < 2 || h < 2) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(heat, 0, 0, w, h);
    if (!contour || contourW !== w || contourH !== h) buildContours(w, h);
    ctx.strokeStyle = "#000";
    ctx.lineWidth = Math.max(1, w / 900);
    ctx.lineJoin = "round";
    ctx.stroke(contour);
    var i;
    for (i = 0; i < walkers.length; i++) drawWalker(walkers[i], w, h);
    if (keys && cursor) {
      var c = cellXY(cursor[0], cursor[1], w, h);
      var arm = Math.max(6, w / 140);
      ctx.strokeStyle = "#000";
      ctx.lineWidth = Math.max(1.2, w / 800);
      ctx.beginPath();
      ctx.moveTo(c[0] - arm, c[1]);
      ctx.lineTo(c[0] + arm, c[1]);
      ctx.moveTo(c[0], c[1] - arm);
      ctx.lineTo(c[0], c[1] + arm);
      ctx.stroke();
    }
  }

  function climb(i, j) {
    var path = [[i, j]];
    var seen = {};
    seen[j * COLS + i] = true;
    var ci = i;
    var cj = j;
    var guard;
    for (guard = 0; guard < 800; guard++) {
      var best = field[cj * COLS + ci];
      var bi = ci;
      var bj = cj;
      var dj, di, ni, nj, v;
      for (dj = -1; dj <= 1; dj++) {
        for (di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          ni = ci + di;
          nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= COLS || nj >= ROWS) continue;
          v = field[nj * COLS + ni];
          if (v > best + 1e-8) {
            best = v;
            bi = ni;
            bj = nj;
          }
        }
      }
      if (bi === ci && bj === cj) break;
      var key = bj * COLS + bi;
      if (seen[key]) break;
      seen[key] = true;
      path.push([bi, bj]);
      ci = bi;
      cj = bj;
    }
    return path;
  }

  function tick() {
    var alive = false;
    var i, hop;
    for (i = 0; i < walkers.length; i++) {
      if (walkers[i].shown < walkers[i].path.length) {
        hop = walkers[i].path.length > 50 ? 2 : 1;
        walkers[i].shown = Math.min(walkers[i].path.length, walkers[i].shown + hop);
        alive = true;
      }
    }
    draw();
    if (alive && !reduced) raf = window.requestAnimationFrame(tick);
    else raf = 0;
  }

  function ensureAnim() {
    if (reduced || raf) return;
    raf = window.requestAnimationFrame(tick);
  }

  function addWalker(i, j) {
    if (walkers.length > 14) walkers.shift();
    var path = climb(i, j);
    walkers.push({
      path: path,
      shown: reduced ? path.length : 1
    });
    if (reduced) draw();
    else ensureAnim();
  }

  function cellFromEvent(ev) {
    var rect = canvas.getBoundingClientRect();
    var x = (ev.clientX - rect.left) / rect.width;
    var y = (ev.clientY - rect.top) / rect.height;
    if (x < 0 || y < 0 || x > 1 || y > 1) return null;
    return [
      Math.min(COLS - 1, Math.max(0, Math.floor(x * COLS))),
      Math.min(ROWS - 1, Math.max(0, Math.floor(y * ROWS)))
    ];
  }

  function resize() {
    var rect = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      contour = null;
    }
    draw();
  }

  function setMode(nextRugged) {
    rugged = nextRugged;
    smoothBtn.setAttribute("aria-pressed", rugged ? "false" : "true");
    ruggedBtn.setAttribute("aria-pressed", rugged ? "true" : "false");
    generate(seed);
  }

  canvas.addEventListener("pointerdown", function (ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    var cell = cellFromEvent(ev);
    if (!cell) return;
    cursor = cell;
    addWalker(cell[0], cell[1]);
  });

  canvas.addEventListener("keydown", function (ev) {
    var move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (move[ev.key]) {
      ev.preventDefault();
      keys = true;
      if (!cursor) cursor = [(COLS / 2) | 0, (ROWS / 2) | 0];
      cursor = [
        Math.min(COLS - 1, Math.max(0, cursor[0] + move[ev.key][0] * 2)),
        Math.min(ROWS - 1, Math.max(0, cursor[1] + move[ev.key][1] * 2))
      ];
      draw();
      return;
    }
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      keys = true;
      if (!cursor) cursor = [(COLS / 2) | 0, (ROWS / 2) | 0];
      addWalker(cursor[0], cursor[1]);
    }
  });

  regenBtn.addEventListener("click", function () {
    var mixed = rand((seed ^ (Date.now() | 0)) || 1);
    generate(mixed[0] || 1);
  });
  smoothBtn.addEventListener("click", function () { setMode(false); });
  ruggedBtn.addEventListener("click", function () { setMode(true); });

  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  else window.addEventListener("resize", resize);

  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.addEventListener) {
    motion.addEventListener("change", function () {
      reduced = motion.matches;
      if (reduced) {
        var i;
        for (i = 0; i < walkers.length; i++) walkers[i].shown = walkers[i].path.length;
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
        draw();
      }
    });
  }

  generate(seed);
  resize();
  document.documentElement.classList.add("js");
})();
