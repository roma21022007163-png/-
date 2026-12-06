/* ==========================================================================
   svt_props.js — Reusable Sculpted 3D Props, Landmarks & Micro-Vignettes
   Project: Sled v Tishine (След в тишине)
   Compatible with offline Android WebView + local libs/three.min.js
   Load AFTER libs/three.min.js, js/svt_shaders.js, js/svt_textures.js
   ========================================================================== */
(function (global) {
  'use strict';
  if (typeof global.THREE === 'undefined') {
    console.warn('[SVTProps] THREE is not loaded. Include libs/three.min.js first.');
    return;
  }
  var THREE = global.THREE;

  // Shared unit geometries (allocated once to keep memory and draw calls lean)
  var UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
  var UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  var UNIT_CONE = new THREE.ConeGeometry(0.5, 1, 12);
  var UNIT_SPHERE = new THREE.SphereGeometry(0.5, 10, 8);
  var UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
  var UNIT_TORUS = new THREE.TorusGeometry(0.5, 0.09, 8, 16);

  var _matCache = Object.create(null);

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function makeMat(key, opts) {
    if (key && _matCache[key]) return _matCache[key];
    var m;
    if (global.SVTTextures && typeof global.SVTTextures.makeMat === 'function') {
      m = global.SVTTextures.makeMat(opts);
    } else {
      m = new THREE.MeshPhongMaterial({
        color: opts.color !== undefined ? opts.color : 0x888888,
        shininess: 8,
        specular: new THREE.Color(0x16161c),
        transparent: !!opts.transparent,
        opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
        depthWrite: opts.depthWrite !== undefined ? opts.depthWrite : true
      });
    }
    if (key) _matCache[key] = m;
    return m;
  }

  function getWoodMat(tone) {
    var key = 'prop_wood_' + (tone || 'weathered');
    if (_matCache[key]) return _matCache[key];
    var pair = global.SVTTextures ? global.SVTTextures.woodPlanks({ tone: tone || 'weathered' }) : null;
    return makeMat(key, {
      color: 0xffffff,
      map: pair ? pair.map : undefined,
      bumpMap: pair ? pair.bumpMap : undefined,
      bumpScale: 0.03,
      roughness: 0.90,
      metalness: 0.0
    });
  }

  function getRustMat() {
    if (_matCache.prop_rust) return _matCache.prop_rust;
    var pair = global.SVTTextures ? global.SVTTextures.rustedIron() : null;
    return makeMat('prop_rust', {
      color: 0xffffff,
      map: pair ? pair.map : undefined,
      bumpMap: pair ? pair.bumpMap : undefined,
      bumpScale: 0.035,
      roughness: 0.72,
      metalness: 0.35
    });
  }

  function addPart(parent, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx !== undefined ? sx : 1, sy !== undefined ? sy : 1, sz !== undefined ? sz : 1);
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    parent.add(m);
    return m;
  }

  // =========================================================================
  // 1. GROUNDING CONTACT AO SHADOW
  // =========================================================================
  function addContactShadow(parent, x, y, z, sx, sz, opacity) {
    var key = 'ao_mat_' + Math.round((opacity !== undefined ? opacity : 0.65) * 100);
    var mat = _matCache[key];
    if (!mat) {
      var aoTex = global.SVTTextures ? global.SVTTextures.contactAO() : null;
      mat = new THREE.MeshBasicMaterial({
        color: 0x000000,
        map: aoTex || undefined,
        transparent: true,
        opacity: opacity !== undefined ? opacity : 0.65,
        depthWrite: false
      });
      _matCache[key] = mat;
    }
    var m = new THREE.Mesh(UNIT_PLANE, mat);
    m.rotation.x = -Math.PI * 0.5;
    m.position.set(x || 0, (y || 0) + 0.015, z || 0);
    m.scale.set(sx || 1.4, sz || sx || 1.4, 1);
    parent.add(m);
    return m;
  }

  // =========================================================================
  // 2. OVERHEAD POWER LINE WITH SAGGING CATENARY CABLES & STORM SPARKS
  // =========================================================================
  function buildPowerLine(opts) {
    opts = opts || {};
    var poles = opts.poles || [
      { x: -3.2, z: -3.0, leanZ: 0.04, leanX: -0.03 },
      { x: 3.1, z: -10.5, leanZ: -0.03, leanX: 0.04 },
      { x: -3.0, z: -17.0, leanZ: 0.05, leanX: -0.02 }
    ];
    var height = opts.height || 5.4;
    var sag = opts.sag || 0.72;
    var group = new THREE.Group();
    var woodMat = getWoodMat('dark');
    var rustMat = getRustMat();
    var ceramicMat = makeMat('ceramic_ins', { color: 0x9aa8b4, roughness: 0.45, metalness: 0.1 });

    var anchorPairs = []; // [ [leftVec, rightVec], ... ]
    var sparkPoints = [];

    for (var i = 0; i < poles.length; i++) {
      var p = poles[i];
      var pg = new THREE.Group();
      pg.position.set(p.x, p.y || 0, p.z);
      pg.rotation.set(p.leanX || 0, p.rotY || 0, p.leanZ || 0);

      // Main wooden pole + base collar
      addPart(pg, UNIT_CYL, woodMat, 0, height * 0.5, 0, 0.24, height, 0.24);
      addPart(pg, UNIT_CYL, rustMat, 0, 0.35, 0, 0.30, 0.7, 0.30);
      // Crossarm timber + diagonal iron braces
      addPart(pg, UNIT_BOX, woodMat, 0, height - 0.35, 0, 1.55, 0.12, 0.12);
      addPart(pg, UNIT_BOX, rustMat, -0.34, height - 0.62, 0, 0.04, 0.65, 0.04, 0, 0, -0.58);
      addPart(pg, UNIT_BOX, rustMat, 0.34, height - 0.62, 0, 0.04, 0.65, 0.04, 0, 0, 0.58);
      // Two ceramic insulators on crossarm ends
      addPart(pg, UNIT_CYL, ceramicMat, -0.62, height - 0.22, 0, 0.09, 0.16, 0.09);
      addPart(pg, UNIT_CYL, ceramicMat, 0.62, height - 0.22, 0, 0.09, 0.16, 0.09);

      group.add(pg);
      addContactShadow(group, p.x, p.y || 0, p.z, 1.2, 1.2, 0.55);

      // Compute approximate world positions of the two insulators
      pg.updateMatrixWorld(true);
      var leftA = new THREE.Vector3(-0.62, height - 0.16, 0).applyMatrix4(pg.matrixWorld);
      var rightA = new THREE.Vector3(0.62, height - 0.16, 0).applyMatrix4(pg.matrixWorld);
      anchorPairs.push([leftA, rightA]);
      sparkPoints.push(i % 2 === 0 ? leftA.clone() : rightA.clone());
    }

    // Batched sagging cables (single LineSegments draw call!)
    var segsPerSpan = 10;
    var verts = [];
    var baseVerts = [];
    var spanMeta = [];
    for (var s = 0; s < anchorPairs.length - 1; s++) {
      for (var wireIdx = 0; wireIdx < 2; wireIdx++) {
        var a = anchorPairs[s][wireIdx];
        var b = anchorPairs[s + 1][wireIdx];
        var wSag = sag * (wireIdx === 0 ? 1.0 : 1.18);
        for (var k = 0; k < segsPerSpan; k++) {
          var t0 = k / segsPerSpan;
          var t1 = (k + 1) / segsPerSpan;
          var p0x = a.x + (b.x - a.x) * t0;
          var p0y = a.y + (b.y - a.y) * t0 - Math.sin(t0 * Math.PI) * wSag;
          var p0z = a.z + (b.z - a.z) * t0;
          var p1x = a.x + (b.x - a.x) * t1;
          var p1y = a.y + (b.y - a.y) * t1 - Math.sin(t1 * Math.PI) * wSag;
          var p1z = a.z + (b.z - a.z) * t1;
          verts.push(p0x, p0y, p0z, p1x, p1y, p1z);
          baseVerts.push(p0x, p0y, p0z, p1x, p1y, p1z);
          spanMeta.push(Math.sin(t0 * Math.PI), Math.sin(t1 * Math.PI));
        }
      }
    }

    var wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    var wireMat = new THREE.LineBasicMaterial({ color: 0x161c24, transparent: true, opacity: 0.9 });
    var wires = new THREE.LineSegments(wireGeo, wireMat);
    group.add(wires);

    // Optional blue storm spark sprite on pole insulators
    var haloTex = global.SVTTextures ? global.SVTTextures.glowHalo('cold') : null;
    var sparkMat = new THREE.SpriteMaterial({
      map: haloTex || undefined,
      color: 0x8be4ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var sparkSprite = new THREE.Sprite(sparkMat);
    sparkSprite.scale.set(0.95, 0.95, 1);
    if (sparkPoints.length > 0) sparkSprite.position.copy(sparkPoints[0]);
    group.add(sparkSprite);

    var _sparkTimer = 0;
    var _sparkLife = 0;

    function update(t, stormIntensity) {
      var wind = clamp(stormIntensity || 0.15, 0.0, 1.5);
      // Gentle wire sway in wind
      var posArr = wireGeo.attributes.position.array;
      for (var idx = 0, mIdx = 0; idx < posArr.length; idx += 6, mIdx += 2) {
        var sway0 = Math.sin(t * (1.8 + wind * 2.1) + idx * 0.05) * 0.06 * wind * spanMeta[mIdx];
        var sway1 = Math.sin(t * (1.8 + wind * 2.1) + (idx + 3) * 0.05) * 0.06 * wind * spanMeta[mIdx + 1];
        posArr[idx] = baseVerts[idx] + sway0;
        posArr[idx + 3] = baseVerts[idx + 3] + sway1;
      }
      wireGeo.attributes.position.needsUpdate = true;

      // Occasional storm sparks at insulator tips
      if (wind > 0.55 && sparkPoints.length > 0) {
        _sparkTimer -= 0.016;
        if (_sparkTimer <= 0) {
          _sparkTimer = 1.6 + Math.random() * 2.8;
          _sparkLife = 0.24;
          var pick = sparkPoints[Math.floor(Math.random() * sparkPoints.length)];
          sparkSprite.position.copy(pick);
        }
        if (_sparkLife > 0) {
          _sparkLife -= 0.016;
          var pulse = Math.max(0, _sparkLife / 0.24);
          sparkMat.opacity = pulse * (0.65 + 0.35 * Math.sin(t * 70.0));
          var sc = 0.65 + pulse * 0.75;
          sparkSprite.scale.set(sc, sc, 1);
        } else {
          sparkMat.opacity = 0.0;
        }
      } else {
        sparkMat.opacity = 0.0;
      }
    }

    group.userData.update = update;
    return group;
  }

  // =========================================================================
  // 3. DISTANT HORIZON LANDMARK (Island Ridge + Clock Tower + Beacon 104.7)
  // =========================================================================
  function buildDistantLandmark(opts) {
    opts = opts || {};
    var group = new THREE.Group();
    group.position.set(opts.x || 0, opts.y || -0.35, opts.z || -46);

    var silMat = makeMat('distant_sil', { color: 0x09131f, roughness: 0.96, metalness: 0.0 });
    var towerMat = makeMat('distant_tower', { color: 0x0e1c2e, roughness: 0.92, metalness: 0.0 });
    var clockFaceMat = new THREE.MeshBasicMaterial({ color: 0x7ac8e8, transparent: true, opacity: 0.52 });

    // Layered rocky island silhouette
    addPart(group, UNIT_CONE, silMat, -7.5, 2.2, 0, 15.0, 5.2, 7.5);
    addPart(group, UNIT_CONE, silMat, 2.5, 3.1, -1.5, 19.0, 6.8, 8.5);
    addPart(group, UNIT_CONE, silMat, 11.5, 1.9, 1.0, 13.0, 4.4, 7.0);

    // Ruined Clock Tower silhouette (left-center)
    addPart(group, UNIT_BOX, towerMat, -3.4, 7.6, -1.2, 2.5, 8.6, 2.5);
    addPart(group, UNIT_CONE, towerMat, -3.4, 13.3, -1.2, 3.2, 3.1, 3.2);
    // Faint glowing clock dial facing the pier
    var dial = new THREE.Mesh(new THREE.CircleGeometry(0.68, 14), clockFaceMat);
    dial.position.set(-3.4, 9.8, 0.12);
    group.add(dial);

    // Lighthouse / Radio Mast 104.7 (right-center)
    addPart(group, UNIT_CYL, towerMat, 5.6, 8.4, -1.6, 1.45, 9.8, 1.45);
    addPart(group, UNIT_CYL, towerMat, 5.6, 13.7, -1.6, 1.85, 0.55, 1.85);
    addPart(group, UNIT_CYL, towerMat, 5.6, 15.8, -1.6, 0.18, 3.8, 0.18);

    // Pulsing Red Aviation / 104.7 Beacon Halo
    var redHaloTex = global.SVTTextures ? global.SVTTextures.glowHalo('red') : null;
    var beaconMat = new THREE.SpriteMaterial({
      map: redHaloTex || undefined,
      color: 0xff4030,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var beacon = new THREE.Sprite(beaconMat);
    beacon.position.set(5.6, 17.6, -1.5);
    beacon.scale.set(3.2, 3.2, 1);
    group.add(beacon);

    // Warm Lighthouse Lantern Core
    var warmHaloTex = global.SVTTextures ? global.SVTTextures.glowHalo('warm') : null;
    var lanternMat = new THREE.SpriteMaterial({
      map: warmHaloTex || undefined,
      color: 0xffc478,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var lantern = new THREE.Sprite(lanternMat);
    lantern.position.set(5.6, 13.9, -0.7);
    lantern.scale.set(2.4, 2.4, 1);
    group.add(lantern);

    function update(t) {
      // Rhythmic 104.7 beacon heartbeat pulse
      var pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.1), 4.0);
      beaconMat.opacity = 0.25 + pulse * 0.72;
      var sc = 2.2 + pulse * 2.1;
      beacon.scale.set(sc, sc, 1);
      lanternMat.opacity = 0.35 + 0.28 * (0.5 + 0.5 * Math.sin(t * 0.85));
    }

    group.userData.update = update;
    return group;
  }

  // =========================================================================
  // 4. MICRO-VIGNETTE: ABANDONED TIPPED BICYCLE
  // =========================================================================
  function buildAbandonedBike(opts) {
    opts = opts || {};
    var group = new THREE.Group();
    group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    group.rotation.y = opts.rotY || 0;

    var bike = new THREE.Group();
    // Tipped sideways into the grass/mud
    bike.position.set(0, 0.16, 0);
    bike.rotation.set(1.22, 0.15, 0.18);

    var frameMat = makeMat('bike_frame', { color: 0x6b2824, roughness: 0.72, metalness: 0.28 });
    var tireMat = makeMat('bike_tire', { color: 0x1a1c20, roughness: 0.92, metalness: 0.0 });
    var rustMat = getRustMat();

    // Two wheels (torus + hub + spokes cross)
    addPart(bike, UNIT_TORUS, tireMat, -0.44, 0, 0, 0.56, 0.56, 0.56);
    addPart(bike, UNIT_CYL, rustMat, -0.44, 0, 0, 0.08, 0.09, 0.08, Math.PI * 0.5, 0, 0);
    addPart(bike, UNIT_TORUS, tireMat, 0.44, 0, 0, 0.56, 0.56, 0.56);
    addPart(bike, UNIT_CYL, rustMat, 0.44, 0, 0, 0.08, 0.09, 0.08, Math.PI * 0.5, 0, 0);

    // Frame tubes
    addPart(bike, UNIT_CYL, frameMat, 0.0, 0.26, 0, 0.04, 0.72, 0.04, 0, 0, Math.PI * 0.5);
    addPart(bike, UNIT_CYL, frameMat, -0.22, 0.14, 0, 0.04, 0.52, 0.04, 0, 0, -0.58);
    addPart(bike, UNIT_CYL, frameMat, 0.28, 0.22, 0, 0.04, 0.56, 0.04, 0, 0, 0.34);
    // Handlebars & saddle
    addPart(bike, UNIT_CYL, rustMat, 0.36, 0.48, 0, 0.035, 0.52, 0.035, Math.PI * 0.5, 0, 0);
    addPart(bike, UNIT_BOX, tireMat, -0.18, 0.42, 0, 0.22, 0.06, 0.11);

    group.add(bike);
    addContactShadow(group, 0, 0, 0, 1.5, 1.1, 0.58);
    return group;
  }

  // =========================================================================
  // 5. MICRO-VIGNETTE: WEATHERED ROADSIDE MAILBOX ("ПРИЧАЛ-4")
  // =========================================================================
  function buildOldMailbox(opts) {
    opts = opts || {};
    var group = new THREE.Group();
    group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    group.rotation.y = opts.rotY || 0;

    var woodMat = getWoodMat('weathered');
    var rustMat = getRustMat();
    var boxMat = makeMat('mailbox_blue', { color: 0x2b4156, roughness: 0.78, metalness: 0.25 });

    // Slightly leaning wooden post + cross bracket
    var post = new THREE.Group();
    post.rotation.z = 0.06;
    addPart(post, UNIT_BOX, woodMat, 0, 0.64, 0, 0.11, 1.28, 0.11);
    addPart(post, UNIT_BOX, woodMat, 0, 1.18, 0, 0.32, 0.06, 0.24);
    // Mailbox body + curved roof + ajar door
    addPart(post, UNIT_BOX, boxMat, 0, 1.33, 0, 0.26, 0.24, 0.44);
    addPart(post, UNIT_CYL, rustMat, 0, 1.45, 0, 0.26, 0.44, 0.14, Math.PI * 0.5, 0, 0);
    // Ajar front flap
    addPart(post, UNIT_BOX, rustMat, 0, 1.26, 0.27, 0.24, 0.20, 0.025, 0.95, 0, 0);
    // Red flag bent down
    addPart(post, UNIT_BOX, makeMat('mb_flag', { color: 0x8f2c24, roughness: 0.75 }), 0.145, 1.38, 0.08, 0.02, 0.14, 0.06, 0.4, 0, 0);

    // Readable weathered nameplate
    if (global.SVTTextures) {
      var labelTex = global.SVTTextures.configureTex(
        new THREE.CanvasTexture(global.SVTTextures.makeCanvas(256, function (g, s) {
          g.fillStyle = '#25384a';
          g.fillRect(0, 0, s, s);
          g.strokeStyle = 'rgba(210,198,175,0.45)';
          g.lineWidth = 6;
          g.strokeRect(10, 44, s - 20, s - 88);
          g.fillStyle = '#d8d2c4';
          g.font = 'bold 34px monospace';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(opts.label || 'ПРИЧАЛ-4', s * 0.5, s * 0.46);
          g.fillStyle = 'rgba(200,175,140,0.65)';
          g.font = '20px monospace';
          g.fillText(opts.sublabel || 'СЕКТОР 104.7', s * 0.5, s * 0.66);
        })),
        { repeat: false }
      );
      var plate = new THREE.Mesh(
        UNIT_PLANE,
        makeMat(null, { map: labelTex, roughness: 0.86, metalness: 0.0 })
      );
      plate.position.set(0.135, 1.33, 0);
      plate.rotation.y = Math.PI * 0.5;
      plate.scale.set(0.38, 0.18, 1);
      post.add(plate);
    }

    group.add(post);
    addContactShadow(group, 0, 0, 0, 0.85, 0.85, 0.52);
    return group;
  }

  // =========================================================================
  // 6. STORYTELLING TRAIL: WET MUDDY BOOTPRINTS
  // =========================================================================
  function buildBootTrail(opts) {
    opts = opts || {};
    var group = new THREE.Group();
    var start = opts.start || { x: 0.0, z: -13.0 };
    var end = opts.end || { x: 0.0, z: -21.0 };
    var steps = opts.steps || 12;
    var y = opts.y !== undefined ? opts.y : 0.018;
    var bootTex = global.SVTTextures ? global.SVTTextures.bootPrint() : null;
    var mat = new THREE.MeshBasicMaterial({
      color: opts.color !== undefined ? opts.color : 0xffffff,
      map: bootTex || undefined,
      transparent: true,
      opacity: opts.opacity !== undefined ? opts.opacity : 0.68,
      depthWrite: false
    });
    var dx = end.x - start.x;
    var dz = end.z - start.z;
    var yaw = Math.atan2(dx, dz);
    for (var i = 0; i < steps; i++) {
      var t = steps > 1 ? i / (steps - 1) : 0;
      var side = (i % 2 === 0 ? -1 : 1) * 0.17;
      var px = start.x + dx * t + Math.cos(yaw) * side;
      var pz = start.z + dz * t - Math.sin(yaw) * side;
      var m = new THREE.Mesh(UNIT_PLANE, mat);
      m.rotation.set(-Math.PI * 0.5, 0, yaw + (i % 2 === 0 ? 0.06 : -0.06));
      m.position.set(px, y, pz);
      m.scale.set(0.18, 0.34, 1);
      group.add(m);
    }
    return group;
  }

  // =========================================================================
  // 7. ORGANIC MULTI-TIERED PINE TREE (12-segment silhouette + lean + AO)
  // =========================================================================
  function buildMultiPine(opts) {
    opts = opts || {};
    var group = new THREE.Group();
    group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    var scale = opts.scale || 1.0;
    var trunkMat = getWoodMat('dark');
    var foliageMat = makeMat('pine_foliage', { color: opts.foliageColor || 0x16261d, roughness: 0.92, metalness: 0.0 });

    var tree = new THREE.Group();
    tree.rotation.set(opts.leanX || 0.02, opts.rotY || 0, opts.leanZ || -0.02);
    tree.scale.setScalar(scale);

    addPart(tree, UNIT_CYL, trunkMat, 0, 2.2, 0, 0.34, 4.4, 0.34);
    var tiers = [
      { y: 2.3, r: 2.35, h: 1.95 },
      { y: 3.45, r: 1.95, h: 1.85 },
      { y: 4.5, r: 1.48, h: 1.65 },
      { y: 5.45, r: 0.96, h: 1.45 }
    ];
    for (var i = 0; i < tiers.length; i++) {
      var tr = tiers[i];
      addPart(tree, UNIT_CONE, foliageMat, (i % 2 === 0 ? 0.04 : -0.04), tr.y, 0, tr.r, tr.h, tr.r, 0, i * 0.7, 0);
    }

    group.add(tree);
    addContactShadow(group, 0, 0, 0, 2.4 * scale, 2.4 * scale, 0.55);
    return group;
  }

  // =========================================================================
  // 8. ORGANIC CRATE / BARREL CLUSTER (Odd-group composition)
  // =========================================================================
  function buildCrateCluster(opts) {
    opts = opts || {};
    var group = new THREE.Group();
    group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    group.rotation.y = opts.rotY || 0;
    var woodMat = getWoodMat('weathered');
    var rustMat = getRustMat();

    // Primary crate + angled secondary crate + top small box
    addPart(group, UNIT_BOX, woodMat, 0, 0.34, 0, 0.72, 0.68, 0.68, 0, 0.12, 0);
    addPart(group, UNIT_BOX, rustMat, 0, 0.34, 0, 0.74, 0.08, 0.70, 0, 0.12, 0);
    addPart(group, UNIT_BOX, woodMat, 0.72, 0.25, 0.18, 0.54, 0.50, 0.54, 0, -0.34, 0);
    addPart(group, UNIT_CYL, rustMat, -0.58, 0.42, 0.24, 0.50, 0.84, 0.50, 0, 0, 0.03);
    addContactShadow(group, 0.08, 0, 0.12, 2.2, 1.5, 0.58);
    return group;
  }

  global.SVTProps = {
    version: '1.0.0',
    geoms: {
      box: UNIT_BOX,
      cyl: UNIT_CYL,
      cone: UNIT_CONE,
      sphere: UNIT_SPHERE,
      plane: UNIT_PLANE,
      torus: UNIT_TORUS
    },
    addContactShadow: addContactShadow,
    buildPowerLine: buildPowerLine,
    buildDistantLandmark: buildDistantLandmark,
    buildAbandonedBike: buildAbandonedBike,
    buildOldMailbox: buildOldMailbox,
    buildBootTrail: buildBootTrail,
    buildMultiPine: buildMultiPine,
    buildCrateCluster: buildCrateCluster
  };
})(window);
