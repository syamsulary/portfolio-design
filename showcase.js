/*
 * Craft showcase motion. Two ways to make a tile move, no overlays or labels:
 *
 * 1) A still shot with a slow camera tour. The camera glides into each region, rests, and
 *    moves on, then pulls back to the whole shot. Put data-showcase on the element that
 *    holds one <img>:
 *
 *      <div class="craft-screen" data-showcase='[{"x":0.70,"y":0.29,"w":0.25,"h":0.21},
 *                                                {"x":0.58,"y":0.63,"w":0.39,"h":0.32}]'>
 *        <img src="uploads/craft-01.png" alt="…">
 *      </div>
 *
 *    x, y, w, h are fractions of the image (0 to 1, from the top-left corner).
 *    Optional: data-showcase-hold="1800" (ms resting on each region),
 *    data-showcase-move="1800" (ms per move), data-showcase-zoom="1.8" (max zoom).
 *
 * 2) A screen recording. Any <video> inside .craft-media plays muted on a loop while the
 *    tile is on screen and pauses when it is not:
 *
 *      <div class="craft-media"><video src="uploads/craft-02.mp4" poster="uploads/craft-02.jpg"></video></div>
 *
 * Everything pauses in background tabs and stays still for people who ask for reduced motion.
 */
(function () {
  if (window.__craftShowcase) return;
  window.__craftShowcase = true;

  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var players = [];
  window.__craftShowcasePlayers = function () { return players; };

  // Smooth start and stop, no overshoot
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function watch(el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (entries) { cb(entries[0].isIntersecting); }, { threshold: 0.2 }).observe(el);
  }

  function Player(el) {
    this.el = el;
    this.img = el.querySelector('img');
    try { this.focus = JSON.parse(el.getAttribute('data-showcase') || '[]'); } catch (e) { this.focus = []; }
    this.hold = +el.getAttribute('data-showcase-hold') || 1800;
    this.move = +el.getAttribute('data-showcase-move') || 1800;
    this.maxZ = +el.getAttribute('data-showcase-zoom') || 1.8;
    this.overview = 2200;
    this.t = 0;
    this.visible = false;
    var self = this;
    watch(el, function (v) { self.visible = v; });
    el.setAttribute('data-sc-on', '');
  }

  // Stage size: the image covers the box, top-aligned (like object-fit:cover; object-position:top)
  Player.prototype.layout = function () {
    var W = this.el.clientWidth, H = this.el.clientHeight;
    var iw = this.img.naturalWidth, ih = this.img.naturalHeight;
    var base = Math.max(W / iw, H / ih);
    return { W: W, H: H, dw: iw * base, dh: ih * base };
  };

  // A camera is a zoom level plus the stage point shown at the centre of the box
  Player.prototype.cams = function (L) {
    var list = [{ z: 1, px: L.dw / 2, py: L.H / 2 }];
    for (var i = 0; i < this.focus.length; i++) {
      var f = this.focus[i];
      var r = { x: f.x * L.dw, y: f.y * L.dh, w: f.w * L.dw, h: f.h * L.dh };
      var z = clamp(Math.min(L.W * 0.8 / r.w, L.H * 0.8 / r.h), 1, this.maxZ);
      list.push({ z: z, px: r.x + r.w / 2, py: r.y + r.h / 2 });
    }
    return list;
  };

  // Turn a camera into a transform that never shows an empty edge
  Player.prototype.place = function (L, z, px, py) {
    var sw = L.dw * z, sh = L.dh * z;
    var tx = L.W / 2 - z * px, ty = L.H / 2 - z * py;
    tx = sw >= L.W ? clamp(tx, L.W - sw, 0) : (L.W - sw) / 2;
    ty = sh >= L.H ? clamp(ty, L.H - sh, 0) : 0;
    return { z: z, tx: tx, ty: ty };
  };

  Player.prototype.frame = function (dt) {
    var img = this.img;
    if (!img || !img.naturalWidth) return;
    var L = this.layout();
    if (!L.W || !L.H) return;
    var cams = this.cams(L);
    var n = cams.length;

    img.style.position = 'absolute';
    img.style.left = '0px';
    img.style.top = '0px';
    img.style.width = L.dw + 'px';
    img.style.height = L.dh + 'px';
    img.style.maxWidth = 'none';
    img.style.transformOrigin = '0 0';

    var still = reduce.matches || n < 2;
    if (!still && this.visible && !document.hidden) this.t += dt;

    // Timeline: overview, then a move and a rest for each region, then a move back
    var segs = [];
    for (var i = 0; i < n; i++) {
      segs.push({ type: 'hold', cam: i, d: i === 0 ? this.overview : this.hold });
      // Longer trips down a tall page get more time, up to 2.4 times the base move
      var to = cams[(i + 1) % n];
      var trip = Math.hypot(to.px - cams[i].px, to.py - cams[i].py) / L.dw;
      segs.push({ type: 'move', from: i, to: (i + 1) % n, d: this.move * clamp(trip / 0.6, 1, 2.4) });
    }
    var total = 0;
    for (var k = 0; k < segs.length; k++) total += segs[k].d;
    var t = still ? 0 : this.t % total;
    var seg = segs[0], local = 0;
    for (var s = 0; s < segs.length; s++) {
      if (t < segs[s].d) { seg = segs[s]; local = t; break; }
      t -= segs[s].d;
    }

    var z, px, py;
    if (seg.type === 'hold') {
      var c = cams[seg.cam];
      // A barely-there drift while resting, so the tile never looks frozen
      var drift = still ? 0 : Math.sin(Math.PI * local / seg.d) * 0.012;
      z = c.z * (1 + drift); px = c.px; py = c.py;
    } else {
      var a = cams[seg.from], b = cams[seg.to];
      var e = ease(local / seg.d);
      z = Math.exp(lerp(Math.log(a.z), Math.log(b.z), e));
      px = lerp(a.px, b.px, e);
      py = lerp(a.py, b.py, e);
      // Long moves pull back a little mid-way (like a map fly-to), so the pan never feels rushed
      var dist = Math.hypot(b.px - a.px, b.py - a.py) / L.dw;
      var dip = clamp(dist / 0.5, 0, 1) * 0.25;
      z = Math.max(1, z * (1 - dip * Math.sin(Math.PI * e)));
    }
    var P = this.place(L, z, px, py);
    img.style.transform = 'translate3d(' + P.tx.toFixed(2) + 'px,' + P.ty.toFixed(2) + 'px,0) scale(' + P.z.toFixed(4) + ')';
  };

  // 3) A long phone screenshot that scrolls by itself, like a person reading down the page:
  //    rest at the top, glide down in a few steps with short pauses, then ease back to the top.
  //      <div class="craft-screen-m" data-scroll-shot><img src="uploads/long-screen.png" alt="…"></div>
  //    Optional: data-scroll-stops="0.3,0.62,1" (stops as fractions of the scroll length).
  //    data-scroll-delay="1400" starts that screen later than its neighbour.
  //    data-scroll-move="1800" / data-scroll-back="2800" slow the glide for long pages.
  function Scroller(el) {
    this.el = el;
    this.img = el.querySelector('img');
    var raw = el.getAttribute('data-scroll-stops');
    this.stops = raw ? raw.split(',').map(Number) : [0.3, 0.62, 1];
    // data-scroll-delay (ms) staggers two screens in one tile so they never move in step
    this.t = -(+el.getAttribute('data-scroll-delay') || 0);
    // longer pages read better with slower moves: data-scroll-move / data-scroll-back (ms)
    this.move = +el.getAttribute('data-scroll-move') || 1200;
    this.back = +el.getAttribute('data-scroll-back') || 1700;
    this.visible = false;
    var self = this;
    watch(el, function (v) { self.visible = v; });
    el.setAttribute('data-sc-on', '');
  }
  Scroller.prototype.frame = function (dt) {
    var img = this.img;
    if (!img || !img.naturalWidth) return;
    var H = this.el.clientHeight, W = this.el.clientWidth;
    var max = Math.max(0, W * img.naturalHeight / img.naturalWidth - H);
    var still = reduce.matches || max < 1;
    if (!still && this.visible && !document.hidden) this.t += dt;

    var hold = 1500, move = this.move, back = this.back, topHold = 1800;
    var pts = [0].concat(this.stops);
    var segs = [{ a: 0, b: 0, d: topHold }];
    for (var i = 1; i < pts.length; i++) {
      segs.push({ a: pts[i - 1], b: pts[i], d: move });
      segs.push({ a: pts[i], b: pts[i], d: hold });
    }
    segs.push({ a: pts[pts.length - 1], b: 0, d: back });
    var total = 0;
    for (var k = 0; k < segs.length; k++) total += segs[k].d;
    var t = still || this.t < 0 ? 0 : this.t % total, f = 0;
    for (var s = 0; s < segs.length; s++) {
      if (t < segs[s].d) { f = lerp(segs[s].a, segs[s].b, ease(t / segs[s].d)); break; }
      t -= segs[s].d;
    }
    img.style.setProperty('height', 'auto', 'important');
    img.style.setProperty('transform', 'translate3d(0,' + (-f * max).toFixed(2) + 'px,0)', 'important');
  };

  function initVideo(v) {
    v.setAttribute('data-sc-on', '');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.preload = 'metadata';
    var on = false;
    function sync() {
      if (on && !reduce.matches && !document.hidden) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else v.pause();
    }
    watch(v, function (vis) { on = vis; sync(); });
    document.addEventListener('visibilitychange', sync);
  }

  function scan() {
    var els = document.querySelectorAll('[data-showcase]:not([data-sc-on])');
    for (var i = 0; i < els.length; i++) {
      if (els[i].querySelector('img')) players.push(new Player(els[i]));
    }
    var longs = document.querySelectorAll('[data-scroll-shot]:not([data-sc-on])');
    for (var m = 0; m < longs.length; m++) {
      if (longs[m].querySelector('img')) players.push(new Scroller(longs[m]));
    }
    var vids = document.querySelectorAll('.craft-media video:not([data-sc-on])');
    for (var j = 0; j < vids.length; j++) initVideo(vids[j]);
    players = players.filter(function (p) { return document.body.contains(p.el); });
  }

  var last = 0;
  function tick(now) {
    var dt = last ? Math.min(64, now - last) : 16;
    last = now;
    for (var i = 0; i < players.length; i++) players[i].frame(dt);
    requestAnimationFrame(tick);
  }

  // The page is rendered by the runtime after load, so keep looking for new tiles
  setInterval(scan, 500);
  if (window.MutationObserver) new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
  requestAnimationFrame(tick);
})();
