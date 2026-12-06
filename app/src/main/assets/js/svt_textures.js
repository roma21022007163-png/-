/* ==========================================================================
   svt_textures.js — Cached 4-Layer Procedural PBR Textures & Anti-Plastic Mats
   Project: Sled v Tishine (След в тишине)
   Compatible with offline Android WebView + local libs/three.min.js
   Load AFTER libs/three.min.js via <script src="js/svt_textures.js"></script>
   ========================================================================== */
(function (global) {
  'use strict';
  if (typeof global.THREE === 'undefined') {
    console.warn('[SVTTextures] THREE is not loaded. Include libs/three.min.js first.');
    return;
  }
  var THREE = global.THREE;

  var _maxAniso = 4;
  var _cache = Object.create(null);

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function init(renderer) {
    if (renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function') {
      _maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
    }
  }

  function configureTex(tex, opts) {
    opts = opts || {};
    if (!opts.linear && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    if (opts.repeat !== false) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      if (opts.repX || opts.repY) {
        tex.repeat.set(opts.repX || 1, opts.repY || 1);
      }
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.minFilter = opts.noMip ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = opts.noMip ? 1 : _maxAniso;
    tex.needsUpdate = true;
    return tex;
  }

  function makeCanvas(size, drawFn) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var g = c.getContext('2d');
    drawFn(g, size);
    return c;
  }

  function makeBumpFromCanvas(srcCanvas, contrast) {
    var s = srcCanvas.width;
    var c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    var g = c.getContext('2d');
    g.drawImage(srcCanvas, 0, 0);
    var img = g.getImageData(0, 0, s, s);
    var d = img.data;
    var k = contrast !== undefined ? contrast : 1.35;
    for (var i = 0; i < d.length; i += 4) {
      var lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      var v = clamp(Math.round((lum - 128) * k + 128), 0, 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var bt = new THREE.CanvasTexture(c);
    return configureTex(bt, { linear: true, repeat: true });
  }

  function stampWeathering(g, s, count, colorStr, minR, maxR, seedOffset) {
    var off = seedOffset || 0;
    for (var i = 0; i < count; i++) {
      var x = hash(i * 3.1 + off) * s;
      var y = hash(i * 7.3 + off + 11) * s;
      var r = minR + hash(i * 5.7 + off + 29) * (maxR - minR);
      var gr = g.createRadialGradient(x, y, r * 0.1, x, y, r);
      gr.addColorStop(0, colorStr);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }

  function getCachedPair(key, size, drawFn, bumpContrast) {
    if (_cache[key]) return _cache[key];
    var canvas = makeCanvas(size, drawFn);
    var map = configureTex(new THREE.CanvasTexture(canvas), { repeat: true });
    var bump = makeBumpFromCanvas(canvas, bumpContrast);
    _cache[key] = { map: map, bumpMap: bump, canvas: canvas };
    return _cache[key];
  }

  function getCachedSingle(key, size, drawFn, opts) {
    if (_cache[key]) return _cache[key];
    var canvas = makeCanvas(size, drawFn);
    var tex = configureTex(new THREE.CanvasTexture(canvas), opts);
    _cache[key] = tex;
    return tex;
  }

  // =========================================================================
  // 4-LAYER PROCEDURAL SURFACE PRESETS (256x256)
  // =========================================================================

  function woodPlanks(opts) {
    opts = opts || {};
    var tone = opts.tone || 'weathered'; // 'weathered' | 'warm' | 'dark'
    var key = 'wood_' + tone;
    return getCachedPair(key, 256, function (g, s) {
      var base = tone === 'warm' ? [118, 84, 56] : (tone === 'dark' ? [52, 42, 36] : [76, 62, 50]);
      g.fillStyle = 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')';
      g.fillRect(0, 0, s, s);
      var planks = 6;
      var ph = s / planks;
      // Layer 1: planks with per-plank jitter
      for (var i = 0; i < planks; i++) {
        var j = Math.round((hash(i * 11.3 + 4) - 0.5) * 18);
        var r = clamp(base[0] + j, 18, 220);
        var grn = clamp(base[1] + j, 15, 200);
        var b = clamp(base[2] + Math.round(j * 0.8), 12, 180);
        g.fillStyle = 'rgb(' + r + ',' + grn + ',' + b + ')';
        g.fillRect(0, i * ph, s, ph);
        // Layer 2: fine grain fibers
        for (var k = 0; k < 24; k++) {
          var fy = i * ph + hash(i * 41 + k * 3.7) * ph;
          g.fillStyle = (k % 2 === 0) ? 'rgba(0,0,0,0.09)' : 'rgba(255,235,210,0.05)';
          g.fillRect(0, fy, s, 1 + hash(k * 9.1) * 1.4);
        }
        // Layer 3: plank seam & faint edge highlight + nails
        g.fillStyle = 'rgba(0,0,0,0.52)';
        g.fillRect(0, i * ph, s, 2);
        g.fillStyle = 'rgba(255,245,230,0.06)';
        g.fillRect(0, i * ph + 2, s, 1);
        var seamX = Math.floor(hash(i * 17.7 + 2) * (s - 40)) + 20;
        g.fillStyle = 'rgba(0,0,0,0.42)';
        g.fillRect(seamX, i * ph, 2, ph);
        g.fillStyle = 'rgba(18,16,14,0.65)';
        g.beginPath();
        g.arc(seamX - 6, i * ph + ph * 0.3, 1.8, 0, Math.PI * 2);
        g.arc(seamX - 6, i * ph + ph * 0.72, 1.8, 0, Math.PI * 2);
        g.arc(seamX + 8, i * ph + ph * 0.5, 1.8, 0, Math.PI * 2);
        g.fill();
      }
      // Layer 4: macro damp/weathering stains
      stampWeathering(g, s, 12, 'rgba(14,18,22,0.22)', 18, 56, 3);
      if (tone === 'weathered') {
        stampWeathering(g, s, 6, 'rgba(38,54,40,0.14)', 14, 42, 41);
      }
    }, 1.5);
  }

  function agedPlaster(opts) {
    opts = opts || {};
    var tone = opts.tone || 'cool'; // 'cool' | 'warm' | 'dark'
    var key = 'plaster_' + tone;
    return getCachedPair(key, 256, function (g, s) {
      var base = tone === 'warm' ? [184, 170, 148] : (tone === 'dark' ? [68, 72, 78] : [132, 140, 148]);
      g.fillStyle = 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')';
      g.fillRect(0, 0, s, s);
      // Subtle vertical wallpaper/plaster bands
      for (var x = 0; x < s; x += 32) {
        g.fillStyle = ((x / 32) % 2 === 0) ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
        g.fillRect(x, 0, 32, s);
      }
      // Fine grain speckles
      for (var i = 0; i < 650; i++) {
        var px = hash(i * 4.3) * s;
        var py = hash(i * 8.9 + 5) * s;
        g.fillStyle = (i % 2 === 0) ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
        g.fillRect(px, py, 2, 2);
      }
      // Macro dampness & ceiling/floor grime
      stampWeathering(g, s, 14, 'rgba(22,26,30,0.14)', 22, 68, 19);
      var edgeGrad = g.createLinearGradient(0, 0, 0, s);
      edgeGrad.addColorStop(0, 'rgba(0,0,0,0.14)');
      edgeGrad.addColorStop(0.16, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(0.84, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = edgeGrad;
      g.fillRect(0, 0, s, s);
    }, 1.15);
  }

  function wetStone(opts) {
    opts = opts || {};
    var key = 'wet_stone_' + (opts.variant || 'dark');
    return getCachedPair(key, 256, function (g, s) {
      g.fillStyle = '#2c3238';
      g.fillRect(0, 0, s, s);
      var rows = 8;
      var rh = s / rows;
      for (var r = 0; r < rows; r++) {
        var cols = 4;
        var cw = s / cols;
        var off = (r % 2) * (cw * 0.5);
        for (var c = -1; c <= cols; c++) {
          var j = Math.round((hash(r * 19 + c * 7.1) - 0.5) * 24);
          var v = clamp(56 + j, 28, 96);
          g.fillStyle = 'rgb(' + (v - 4) + ',' + v + ',' + (v + 6) + ')';
          g.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      for (var i = 0; i < 500; i++) {
        g.fillStyle = (i % 3 === 0) ? 'rgba(200,220,240,0.06)' : 'rgba(0,0,0,0.12)';
        g.fillRect(hash(i * 3.7) * s, hash(i * 9.3) * s, 2, 2);
      }
      stampWeathering(g, s, 14, 'rgba(8,14,22,0.28)', 18, 54, 77);
    }, 1.6);
  }

  function rustedIron(opts) {
    opts = opts || {};
    var key = 'rusted_iron_' + (opts.variant || 'heavy');
    return getCachedPair(key, 256, function (g, s) {
      g.fillStyle = '#363b40';
      g.fillRect(0, 0, s, s);
      // Brushed metal streaks
      for (var y = 0; y < s; y += 2) {
        g.fillStyle = (y % 4 === 0) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
        g.fillRect(0, y, s, 1);
      }
      // Panel seam + rivets
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, 126, s, 3);
      g.fillRect(126, 0, 3, s);
      for (var k = 16; k < s; k += 32) {
        g.fillStyle = 'rgba(18,18,20,0.65)';
        g.beginPath();
        g.arc(k, 120, 2.2, 0, Math.PI * 2);
        g.arc(k, 134, 2.2, 0, Math.PI * 2);
        g.fill();
      }
      // Rust blooms
      stampWeathering(g, s, 14, 'rgba(128,58,24,0.34)', 14, 48, 55);
      stampWeathering(g, s, 8, 'rgba(86,38,18,0.28)', 10, 34, 91);
    }, 1.45);
  }

  function forestGround(opts) {
    opts = opts || {};
    var key = 'forest_ground_' + (opts.variant || 'damp');
    return getCachedPair(key, 256, function (g, s) {
      g.fillStyle = '#252a22';
      g.fillRect(0, 0, s, s);
      stampWeathering(g, s, 16, 'rgba(38,48,30,0.34)', 18, 56, 12);
      stampWeathering(g, s, 14, 'rgba(28,22,16,0.36)', 16, 48, 63);
      // Pine needles & pebbles
      for (var i = 0; i < 480; i++) {
        var x = hash(i * 5.1) * s;
        var y = hash(i * 11.7) * s;
        var a = hash(i * 3.3) * Math.PI;
        g.strokeStyle = (i % 3 === 0) ? 'rgba(92,70,44,0.28)' : 'rgba(42,58,34,0.26)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
        g.stroke();
      }
    }, 1.3);
  }

  // =========================================================================
  // SOFT UTILITY & STORYTELLING DECAL TEXTURES
  // =========================================================================

  function softBokeh() {
    return getCachedSingle('soft_bokeh', 64, function (g, s) {
      var gr = g.createRadialGradient(s * 0.5, s * 0.5, 1, s * 0.5, s * 0.5, s * 0.48);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.65)');
      gr.addColorStop(0.75, 'rgba(255,255,255,0.14)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
    }, { repeat: false, noMip: true });
  }

  function glowHalo(colorHex) {
    var key = 'glow_halo_' + (colorHex || 'warm');
    return getCachedSingle(key, 128, function (g, s) {
      var rgb = colorHex === 'cold' ? '155,220,255' : (colorHex === 'red' ? '255,72,56' : '255,196,118');
      var gr = g.createRadialGradient(s * 0.5, s * 0.5, 2, s * 0.5, s * 0.5, s * 0.49);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.22, 'rgba(' + rgb + ',0.68)');
      gr.addColorStop(0.58, 'rgba(' + rgb + ',0.18)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
    }, { repeat: false, noMip: true });
  }

  function contactAO() {
    return getCachedSingle('contact_ao', 128, function (g, s) {
      var gr = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.08, s * 0.5, s * 0.5, s * 0.49);
      gr.addColorStop(0, 'rgba(0,0,0,0.68)');
      gr.addColorStop(0.52, 'rgba(0,0,0,0.34)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
    }, { repeat: false, noMip: true });
  }

  function wetPuddle() {
    return getCachedSingle('wet_puddle', 256, function (g, s) {
      var blobs = [
        [128, 128, 76], [88, 114, 52], [166, 138, 56], [120, 166, 46], [150, 92, 42]
      ];
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        var gr = g.createRadialGradient(b[0], b[1], b[2] * 0.15, b[0], b[1], b[2]);
        gr.addColorStop(0, 'rgba(32,52,74,0.72)');
        gr.addColorStop(0.68, 'rgba(20,34,52,0.52)');
        gr.addColorStop(1, 'rgba(12,20,32,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(b[0], b[1], b[2], 0, Math.PI * 2);
        g.fill();
      }
      // Faint concentric ripple ring
      g.strokeStyle = 'rgba(170,210,245,0.16)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(134, 124, 28, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(134, 124, 46, 0, Math.PI * 2);
      g.stroke();
    }, { repeat: false });
  }

  function bootPrint() {
    return getCachedSingle('boot_print', 128, function (g, s) {
      g.fillStyle = 'rgba(14,12,10,0.68)';
      // Sole front
      g.beginPath();
      g.ellipse(64, 46, 20, 30, 0, 0, Math.PI * 2);
      g.fill();
      // Heel
      g.beginPath();
      g.ellipse(64, 96, 15, 16, 0, 0, Math.PI * 2);
      g.fill();
      // Tread grooves
      g.strokeStyle = 'rgba(42,36,28,0.45)';
      g.lineWidth = 2;
      for (var y = 26; y <= 66; y += 8) {
        g.beginPath();
        g.moveTo(48, y);
        g.lineTo(80, y);
        g.stroke();
      }
    }, { repeat: false });
  }

  // Anti-plastic material factory (honors high roughness, suppresses Phong glare)
  function makeMat(opts) {
    opts = opts || {};
    var rough = opts.roughness !== undefined ? opts.roughness : 0.88;
    var metal = opts.metalness !== undefined ? opts.metalness : 0.0;
    var isMatte = rough >= 0.78 && metal <= 0.15;
    var p = {
      color: opts.color !== undefined ? opts.color : 0xffffff,
      shininess: isMatte ? 6 : clamp(Math.round((1.0 - rough) * 60), 8, 56),
      specular: new THREE.Color(isMatte ? 0x14151a : (opts.specular || 0x38424e))
    };
    if (opts.map) p.map = opts.map;
    if (opts.bumpMap) {
      p.bumpMap = opts.bumpMap;
      p.bumpScale = opts.bumpScale !== undefined ? opts.bumpScale : 0.028;
    }
    if (opts.emissive !== undefined) p.emissive = new THREE.Color(opts.emissive);
    if (opts.emissiveIntensity !== undefined) p.emissiveIntensity = opts.emissiveIntensity;
    if (opts.transparent) p.transparent = true;
    if (opts.opacity !== undefined) p.opacity = opts.opacity;
    if (opts.depthWrite !== undefined) p.depthWrite = opts.depthWrite;
    if (opts.side !== undefined) p.side = opts.side;
    return new THREE.MeshPhongMaterial(p);
  }

  global.SVTTextures = {
    version: '1.0.0',
    init: init,
    configureTex: configureTex,
    makeCanvas: makeCanvas,
    makeBumpFromCanvas: makeBumpFromCanvas,
    woodPlanks: woodPlanks,
    agedPlaster: agedPlaster,
    wetStone: wetStone,
    rustedIron: rustedIron,
    forestGround: forestGround,
    softBokeh: softBokeh,
    glowHalo: glowHalo,
    contactAO: contactAO,
    wetPuddle: wetPuddle,
    bootPrint: bootPrint,
    makeMat: makeMat
  };
})(window);
