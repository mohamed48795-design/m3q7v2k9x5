/* ============================================================
   دفا — Dafa
   Gate, fireworks, embers, message cards, music.
   ============================================================ */
(function () {
  'use strict';

  /* ----------------------------------------------------------
     Encrypted messages
     AES-GCM ciphertext with a PBKDF2 key derived from the code.
     No plaintext exists in any file the site serves.
     ---------------------------------------------------------- */
  var encBox = document.getElementById('enc');

  function fromB64(b) {
    var s = atob(b), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }

  function deriveKey(cfg, code) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: fromB64(cfg.salt), iterations: cfg.iter, hash: 'SHA-256' },
          base,
          { name: 'AES-GCM', length: 256 },
          false,
          ['decrypt']
        );
      });
  }

  function decryptMessages(cfg, key) {
    return Promise.all(cfg.items.map(function (it) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(it.iv) }, key, fromB64(it.ct));
    })).then(function (bufs) {
      var dec = new TextDecoder();
      return bufs.map(function (b) { return dec.decode(b); });
    });
  }

  var MEDIA_SELECTOR = {
    bg: '.bg__photo',
    p1: '.item--1 .item__media',
    p2: '.item--2 .item__media',
    p3: '.item--3 .item__media',
    p4: '.item--5 .item__media',
    p0: '.item--4 .item__media',
    vid: '.item--4 .item__media'
  };

  function applyMedia(kind, url) {
    var el = document.querySelector(MEDIA_SELECTOR[kind]);
    if (!el) return;
    if (kind === 'bg') {
      el.style.backgroundImage = 'url("' + url + '")';
    } else if (kind === 'p0') {
      el.setAttribute('poster', url);
    } else {
      el.setAttribute('src', url);
      if (kind === 'vid' && el.load) el.load();
    }
  }

  function loadMedia(cfg, key, kinds) {
    var jobs = cfg.media.filter(function (m) { return kinds.indexOf(m.k) !== -1; });
    return Promise.all(jobs.map(function (m) {
      return fetch('assets/' + m.f, { cache: 'force-cache' })
        .then(function (r) { return r.arrayBuffer(); })
        .then(function (buf) {
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(m.iv) }, key, buf);
        })
        .then(function (plain) {
          applyMedia(m.k, URL.createObjectURL(new Blob([plain], { type: m.m })));
        })
        .catch(function () { /* leave that slot empty rather than break the page */ });
    }));
  }

  function paintMessages(list) {
    var els = document.querySelectorAll('.item__msg');
    for (var i = 0; i < els.length && i < list.length; i++) {
      els[i].innerHTML = list[i];
    }
  }

  var gate      = document.getElementById('gate');
  var form      = document.getElementById('gate-form');
  var input     = document.getElementById('pw');
  var gateMsg   = document.getElementById('gate-msg');
  var site      = document.getElementById('site');
  var items     = Array.prototype.slice.call(document.querySelectorAll('.item'));
  var lightbox  = document.getElementById('lightbox');
  var cardText  = document.getElementById('card-text');
  var cardIndex = document.getElementById('card-index');
  var musicBtn  = document.getElementById('music');
  var song      = document.getElementById('song');

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----------------------------------------------------------
     Snow
     ---------------------------------------------------------- */
  (function snow() {
    var layer = document.getElementById('snow');
    if (!layer || reduce) return;
    var w = window.innerWidth;
    var count = w < 480 ? 34 : w < 900 ? 46 : 60;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var f = document.createElement('span');
      f.className = 'flake';
      var size = (1.4 + Math.random() * 3.2).toFixed(1);
      f.style.width = size + 'px';
      f.style.height = size + 'px';
      f.style.left = (Math.random() * 100).toFixed(2) + '%';
      f.style.setProperty('--o', (0.24 + Math.random() * 0.5).toFixed(2));
      f.style.setProperty('--d', (17 + Math.random() * 26).toFixed(1) + 's');
      f.style.setProperty('--delay', (-Math.random() * 40).toFixed(1) + 's');
      f.style.setProperty('--drift', (Math.random() * 120 - 60).toFixed(0) + 'px');
      frag.appendChild(f);
    }
    layer.appendChild(frag);
  })();

  /* ----------------------------------------------------------
     Canvas particles (embers + fireworks)
     ---------------------------------------------------------- */
  var fx  = document.getElementById('fx');
  var fwx = document.getElementById('fireworks');
  var fxCtx  = fx.getContext('2d');
  var fwCtx  = fwx.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var embers = [];
  var sparks = [];
  var running = false;

  function sizeCanvas(c, ctx) {
    c.width  = Math.floor(window.innerWidth * dpr);
    c.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function sizeAll() {
    sizeCanvas(fx, fxCtx);
    sizeCanvas(fwx, fwCtx);
  }
  sizeAll();
  window.addEventListener('resize', function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    sizeAll();
  });

  function loop() {
    var w = window.innerWidth, h = window.innerHeight;
    fxCtx.clearRect(0, 0, w, h);
    fwCtx.clearRect(0, 0, w, h);

    fxCtx.globalCompositeOperation = 'lighter';
    for (var i = embers.length - 1; i >= 0; i--) {
      var p = embers[i];
      p.life += 16;
      if (p.life >= p.max) { embers.splice(i, 1); continue; }
      p.vy -= 0.014;            /* embers drift upward */
      p.vx *= 0.992;
      p.vy *= 0.995;
      p.x += p.vx;
      p.y += p.vy;
      var t = 1 - p.life / p.max;
      var a = t * t * 0.95;
      var r = p.size * (0.5 + t * 0.9);
      fxCtx.beginPath();
      fxCtx.fillStyle = p.color.replace('ALPHA', a.toFixed(3));
      fxCtx.arc(p.x, p.y, r, 0, 6.2832);
      fxCtx.fill();
    }

    if (sparks.length) {
      fwCtx.globalCompositeOperation = 'source-over';
      fwCtx.lineCap = 'round';
      for (var j = sparks.length - 1; j >= 0; j--) {
        var s = sparks[j];
        s.life += 16;
        if (s.life >= s.max) { sparks.splice(j, 1); continue; }
        var k = 1 - s.life / s.max;
        if (s.flash) {
          var rr = s.r * (1 - k * 0.55);
          var g = fwCtx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
          g.addColorStop(0, 'rgba(255,238,206,' + (k * 0.55).toFixed(3) + ')');
          g.addColorStop(0.45, 'rgba(226,168,96,' + (k * 0.28).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(226,168,96,0)');
          fwCtx.fillStyle = g;
          fwCtx.beginPath();
          fwCtx.arc(s.x, s.y, rr, 0, 6.2832);
          fwCtx.fill();
          continue;
        }
        s.px = s.x; s.py = s.y;
        s.vy += 0.026;
        s.vx *= 0.985;
        s.vy *= 0.985;
        s.x += s.vx;
        s.y += s.vy;
        var alpha = Math.pow(k, 1.15) * 0.95;
        fwCtx.strokeStyle = s.color.replace('ALPHA', alpha.toFixed(3));
        fwCtx.lineWidth = s.size * (0.5 + k * 0.85);
        fwCtx.beginPath();
        fwCtx.moveTo(s.px, s.py);
        fwCtx.lineTo(s.x, s.y);
        fwCtx.stroke();
      }
    }

    if (embers.length || sparks.length) {
      requestAnimationFrame(loop);
    } else {
      running = false;
      fxCtx.clearRect(0, 0, w, h);
      fwCtx.clearRect(0, 0, w, h);
    }
  }
  function kick() {
    if (running) return;
    running = true;
    requestAnimationFrame(loop);
  }

  /* Ember burst from the perimeter of one item's frame */
  var EMBER_COLORS = [
    'rgba(255,214,160,ALPHA)',
    'rgba(255,190,120,ALPHA)',
    'rgba(255,244,220,ALPHA)',
    'rgba(232,196,146,ALPHA)',
    'rgba(255,166,92,ALPHA)'
  ];

  function sparkFrom(el) {
    if (reduce) return;
    var r = el.getBoundingClientRect();
    var w = r.width, h = r.height;
    var per = 2 * (w + h);
    var n = Math.round(Math.min(96, Math.max(46, per / 9)));

    for (var i = 0; i < n; i++) {
      var d = Math.random() * per;
      var x, y, nx, ny;
      if (d < w) { x = r.left + d; y = r.top; nx = 0; ny = -1; }
      else if ((d -= w) < h) { x = r.right; y = r.top + d; nx = 1; ny = 0; }
      else if ((d -= h) < w) { x = r.right - d; y = r.bottom; nx = 0; ny = 1; }
      else { d -= w; x = r.left; y = r.bottom - d; nx = -1; ny = 0; }

      var speed = 0.35 + Math.random() * 2.1;
      embers.push({
        x: x + (Math.random() - 0.5) * 3,
        y: y + (Math.random() - 0.5) * 3,
        vx: nx * speed + (Math.random() - 0.5) * 0.85,
        vy: ny * speed + (Math.random() - 0.5) * 0.85 - 0.32,
        life: 0,
        max: 620 + Math.random() * 980,
        size: 0.6 + Math.random() * 1.9,
        color: EMBER_COLORS[(Math.random() * EMBER_COLORS.length) | 0]
      });
    }
    kick();
  }

  /* ----------------------------------------------------------
     Welcome fireworks
     ---------------------------------------------------------- */
  var FW_COLORS = [
    'rgba(190,116,32,ALPHA)',
    'rgba(168,86,36,ALPHA)',
    'rgba(206,152,62,ALPHA)',
    'rgba(136,126,74,ALPHA)',
    'rgba(112,78,40,ALPHA)'
  ];

  function burst(cx, cy, count, power) {
    var base = FW_COLORS[(Math.random() * FW_COLORS.length) | 0];
    sparks.push({ x: cx, y: cy, flash: true, r: power * 26, life: 0, max: 520 });
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count + Math.random() * 0.14;
      var sp  = power * (0.42 + Math.random() * 0.95);
      sparks.push({
        x: cx, y: cy, px: cx, py: cy,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0,
        max: 980 + Math.random() * 780,
        size: 1.5 + Math.random() * 2.3,
        color: Math.random() < 0.28 ? base : FW_COLORS[(Math.random() * FW_COLORS.length) | 0]
      });
    }
    kick();
  }

  function fireworks(big) {
    if (reduce) return;
    fwx.classList.add('is-live');
    var w = window.innerWidth, h = window.innerHeight;
    var spots = [
      [w * 0.30, h * 0.26, 84, 4.9, 80],
      [w * 0.73, h * 0.20, 78, 4.4, 300],
      [w * 0.50, h * 0.38, 96, 5.2, 560],
      [w * 0.17, h * 0.48, 70, 4.0, 820],
      [w * 0.85, h * 0.44, 74, 4.4, 1060],
      [w * 0.41, h * 0.17, 66, 3.8, 1300],
      [w * 0.63, h * 0.52, 80, 4.6, 1520]
    ];
    if (big) {
      spots = spots.concat([
        [w * 0.50, h * 0.22, 150, 6.6, 60],
        [w * 0.22, h * 0.34, 132, 6.1, 240],
        [w * 0.78, h * 0.30, 138, 6.3, 420],
        [w * 0.38, h * 0.55, 126, 5.8, 700],
        [w * 0.66, h * 0.60, 130, 6.0, 980],
        [w * 0.50, h * 0.42, 160, 7.0, 1300]
      ]);
    }
    spots.forEach(function (s) {
      setTimeout(function () { burst(s[0], s[1], s[2], s[3]); }, s[4]);
    });
    setTimeout(function () {
      fwx.classList.remove('is-live');
      setTimeout(function () {
        if (!sparks.length) fwCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }, 2600);
    }, big ? 5600 : 3400);
  }

  /* ----------------------------------------------------------
     Music
     ---------------------------------------------------------- */
  var musicOn = false;

  function fadeTo(target, ms) {
    if (!song) return;
    var from = song.volume;
    var start = performance.now();
    function step(now) {
      var t = Math.min(1, (now - start) / ms);
      var v = from + (target - from) * t;
      song.volume = Math.max(0, Math.min(1, v));
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function hideMusic() {
    if (musicBtn) musicBtn.hidden = true;
  }

  function startMusic() {
    if (!song) return;
    song.volume = 0;
    var p = song.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        musicOn = true;
        fadeTo(0.55, 2200);
        if (musicBtn) {
          musicBtn.hidden = false;
          musicBtn.classList.remove('is-muted');
          musicBtn.setAttribute('aria-pressed', 'false');
          musicBtn.setAttribute('aria-label', 'كتم الموسيقى');
        }
      }).catch(function () {
        hideMusic();
      });
    }
  }

  if (song) {
    song.addEventListener('error', hideMusic);
    song.addEventListener('stalled', function () { /* keep quiet */ });
  }

  if (musicBtn) {
    musicBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!song) return;
      if (song.muted) {
        song.muted = false;
        song.volume = 0.55;
        musicOn = true;
        musicBtn.classList.remove('is-muted');
        musicBtn.setAttribute('aria-pressed', 'false');
        musicBtn.setAttribute('aria-label', 'كتم الموسيقى');
        song.play().catch(function () {});
      } else {
        song.muted = true;
        musicOn = false;
        musicBtn.classList.add('is-muted');
        musicBtn.setAttribute('aria-pressed', 'true');
        musicBtn.setAttribute('aria-label', 'تشغيل الموسيقى');
      }
    });
  }

  /* ----------------------------------------------------------
     Gate
     ---------------------------------------------------------- */
  if (form) {
    var unlocking = false;
    function wrongCode() {
      input.value = '';
      input.dispatchEvent(new Event('input'));
      gateMsg.textContent = 'مش هي، جرّب تاني.';
      gateMsg.classList.add('is-shown');
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
      input.focus({ preventScroll: true });
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var val = (input.value || '').replace(/\D/g, '');
      if (val.length !== 4 || unlocking) { wrongCode(); return; }
      if (!(window.crypto && crypto.subtle && encBox)) {
        gateMsg.textContent = 'المتصفح ده مش بيدعم الحماية.';
        gateMsg.classList.add('is-shown');
        return;
      }
      unlocking = true;
      var cfg = JSON.parse(encBox.textContent);
      deriveKey(cfg, val)
        .then(function (key) {
          return decryptMessages(cfg, key).then(function (list) {
            paintMessages(list);
            return loadMedia(cfg, key, ['bg', 'p1', 'p2', 'p3', 'p4', 'p0'])
              .then(function () { return key; });
          });
        })
        .then(function (key) {
          unlocking = false;
          open();
          loadMedia(cfg, key, ['vid']);
        })
        .catch(function () {
          unlocking = false;
          wrongCode();
        });
    });
    input.addEventListener('input', function () {
      input.value = input.value.replace(/\D/g, '').slice(0, 4);
      if (gateMsg.classList.contains('is-shown')) {
        gateMsg.classList.remove('is-shown');
      }
      if (input.value.length === 4) {
        if (form.requestSubmit) form.requestSubmit();
        else form.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
    var tap = document.getElementById('gate-tap');
    if (tap) {
      tap.addEventListener('click', function () {
        gate.classList.add('is-armed');
        input.focus({ preventScroll: true });
      });
    }
    setTimeout(function () { input.focus({ preventScroll: true }); }, 900);
  }

  function open() {
    if (document.body.classList.contains('opened')) return;
    document.title = 'دفا';
    document.body.classList.add('opened');
    document.body.classList.remove('gated');

    startMusic();
    fireworks();

    var heroWord = document.getElementById('hero-wordmark');
    if (heroWord) {
      setTimeout(function () {
        heroWord.classList.add('beat');
        fireworks(true);
      }, 2400);
    }

    gate.classList.add('is-out');
    setTimeout(function () {
      gate.setAttribute('aria-hidden', 'true');
      gate.style.display = 'none';
    }, 1100);

    site.setAttribute('aria-hidden', 'false');
    site.classList.add('is-in');
    window.scrollTo(0, 0);
  }

  document.body.classList.add('gated');

  /* ----------------------------------------------------------
     Message cards
     ---------------------------------------------------------- */
  var lastFocus = null;

  function openCard(item) {
    var msgEl = item.querySelector('.item__msg');
    if (!msgEl) return;
    lastFocus = item;
    cardText.innerHTML = msgEl.innerHTML.trim();
    var idx = items.indexOf(item) + 1;
    cardIndex.textContent = pad(idx) + ' / ' + pad(items.length);

    lightbox.hidden = false;
    /* reflow so the transition runs */
    void lightbox.offsetWidth;
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    var closeBtn = lightbox.querySelector('.card__close');
    if (closeBtn) setTimeout(function () {
      var cardEl = document.querySelector('#lightbox .card');
      if (cardEl) { cardEl.setAttribute('tabindex', '-1'); cardEl.focus({ preventScroll: true }); }
      else { closeBtn.focus({ preventScroll: true }); }
    }, 260);
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function closeCard() {
    if (lightbox.hidden) return;
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    setTimeout(function () {
      lightbox.hidden = true;
      cardText.innerHTML = '';
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    }, 380);
  }

  items.forEach(function (item) {
    var frame = item.querySelector('.item__frame');

    function activate(e) {
      if (e.target.closest('.video-sound')) return;
      if (reduce) {
        openCard(item);
        return;
      }
      sparkFrom(frame);
      item.classList.remove('is-sparking');
      void item.offsetWidth;
      item.classList.add('is-sparking');
      setTimeout(function () { item.classList.remove('is-sparking'); }, 1200);
      setTimeout(function () { openCard(item); }, 300);
    }

    item.addEventListener('click', activate);
    item.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate(e);
      }
    });
  });

  lightbox.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) closeCard();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeCard();
  });

  /* Video sound toggle */
  var video = document.querySelector('.item--video video');
  var vbtn  = document.querySelector('.video-sound');
  if (video && vbtn) {
    vbtn.addEventListener('click', function (e) {
      e.stopPropagation();
      video.muted = !video.muted;
      vbtn.setAttribute('aria-pressed', video.muted ? 'false' : 'true');
      if (!video.muted) {
        video.play().catch(function () {});
      }
    });
  }

  /* Play the video only while it is on screen */
  if (video && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          var p = video.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          video.pause();
        }
      });
    }, { threshold: 0.25 }).observe(video);
  }

  /* ----------------------------------------------------------
     Password pins: digit flashes, then masks
     ---------------------------------------------------------- */
  (function pins() {
    var wrap = document.getElementById('pins');
    if (!wrap || !input) return;
    var slots = Array.prototype.slice.call(wrap.querySelectorAll('.pin'));
    var timers = [];
    slots.forEach(function (p) {
      p.innerHTML = '<b class="pin__digit"></b><i class="pin__dot"></i>';
    });
    function render() {
      var v = (input.value || '').replace(/\D/g, '');
      slots.forEach(function (p, i) {
        var d = p.querySelector('.pin__digit');
        if (i < v.length) {
          if (d.textContent !== v.charAt(i)) {
            d.textContent = v.charAt(i);
            p.classList.add('is-lit');
            clearTimeout(timers[i]);
            timers[i] = setTimeout(function () { p.classList.remove('is-lit'); }, 700);
          }
          p.classList.add('is-filled');
        } else {
          d.textContent = '';
          p.classList.remove('is-filled', 'is-lit');
          clearTimeout(timers[i]);
        }
      });
    }
    input.addEventListener('input', render);
    wrap.addEventListener('click', function () { input.focus({ preventScroll: true }); });
    render();
  })();

  /* ----------------------------------------------------------
     Hearts in the brown / olive range
     ---------------------------------------------------------- */
  (function hearts() {
    var path = 'M12 20.7c-.3 0-6.9-4.4-9-8.8C1.3 8.4 3.1 5 6.5 4.4c2-.3 3.9.6 5.1 2.3 1.2-1.7 3.1-2.6 5.1-2.3 3.4.6 5.2 4 3.7 7.5-2.1 4.4-8.7 8.8-9 8.8z';
    var colors = ['#7a5636', '#8a6a4a', '#6f6a45', '#cbb894', '#a98763', '#8f8b60', '#5f4a33'];
    function make(container, n, minS, maxS) {
      if (!container) return;
      for (var i = 0; i < n; i++) {
        var s = minS + Math.random() * (maxS - minS);
        var el = document.createElement('span');
        el.className = 'heart';
        el.style.width = s.toFixed(0) + 'px';
        el.style.height = s.toFixed(0) + 'px';
        el.style.left = (Math.random() * 96).toFixed(2) + '%';
        el.style.top = (Math.random() * 92).toFixed(2) + '%';
        el.style.color = colors[(Math.random() * colors.length) | 0];
        el.style.setProperty('--dx', ((Math.random() * 2 - 1) * 26).toFixed(1) + 'px');
        el.style.setProperty('--dy', (-14 - Math.random() * 44).toFixed(1) + 'px');
        el.style.setProperty('--d', (11 + Math.random() * 15).toFixed(1) + 's');
        el.style.animationDelay = (-Math.random() * 14).toFixed(1) + 's';
        el.style.opacity = (0.24 + Math.random() * 0.4).toFixed(2);
        el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
        container.appendChild(el);
      }
    }
    make(document.getElementById('gate-hearts'), 24, 15, 46);
    make(document.getElementById('bg-hearts'), 20, 16, 54);
  })();

  /* ----------------------------------------------------------
     Dynamic gallery: the item you are on lights up
     ---------------------------------------------------------- */
  (function galleryFocus() {
    var gallery = document.querySelector('.gallery');
    if (!gallery || !items.length) return;
    if (!('IntersectionObserver' in window)) return;
    gallery.classList.add('is-dynamic');
    var current = null;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target._ratio = e.isIntersecting ? e.intersectionRatio : 0;
      });
      var top = null, topR = 0;
      items.forEach(function (it) {
        var r = it._ratio || 0;
        if (r > topR) { topR = r; top = it; }
      });
      if (top && top !== current) {
        if (current) current.classList.remove('is-active');
        top.classList.add('is-active');
        current = top;
      }
    }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
    items.forEach(function (it) { io.observe(it); });
  })();

})();
