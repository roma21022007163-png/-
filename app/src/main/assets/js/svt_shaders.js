/* ==========================================================================
   svt_shaders.js — Shared WebGL1 Mobile GLSL Shader & FX Library
   Project: Sled v Tishine (След в тишине)
   Compatible with offline Android WebView + local libs/three.min.js (WebGL1)
   Load AFTER libs/three.min.js via <script src="js/svt_shaders.js"></script>
   ========================================================================== */
(function (global) {
  'use strict';
  if (typeof global.THREE === 'undefined') {
    console.warn('[SVTShaders] THREE is not loaded. Include libs/three.min.js first.');
    return;
  }
  var THREE = global.THREE;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function toColor(c, fallbackHex) {
    if (c instanceof THREE.Color) return c.clone();
    if (c !== undefined && c !== null) return new THREE.Color(c);
    return new THREE.Color(fallbackHex);
  }

  function toVec3(v, x, y, z) {
    if (v instanceof THREE.Vector3) return v.clone();
    if (Array.isArray(v) && v.length >= 3) return new THREE.Vector3(v[0], v[1], v[2]);
    return new THREE.Vector3(x, y, z);
  }

  // Central shared uniforms updated once per frame across all SVT shaders
  var shared = {
    uTime: { value: 0.0 },
    uFogColor: { value: new THREE.Color(0x0b1320) },
    uFogDensity: { value: 0.025 },
    uFlash: { value: 0.0 }
  };

  var _activeShaders = [];

  function update(dt) {
    var safeDt = clamp(dt || 0.016, 0.0, 0.1);
    shared.uTime.value += safeDt;
    if (shared.uTime.value > 10000.0) {
      shared.uTime.value -= 10000.0;
    }
    if (shared.uFlash.value > 0.001) {
      shared.uFlash.value = Math.max(0.0, shared.uFlash.value - safeDt * 3.8);
    } else if (shared.uFlash.value !== 0.0) {
      shared.uFlash.value = 0.0;
    }
  }

  function syncFog(fog) {
    if (!fog) {
      shared.uFogDensity.value = 0.0;
      return;
    }
    if (fog.color) {
      shared.uFogColor.value.copy(fog.color);
    }
    if (typeof fog.density === 'number') {
      shared.uFogDensity.value = fog.density;
    } else if (typeof fog.far === 'number' && fog.far > 1.0) {
      // Approximate FogExp2 density from linear Fog
      shared.uFogDensity.value = 2.0 / fog.far;
    }
  }

  function setFlash(intensity) {
    shared.uFlash.value = clamp(intensity, 0.0, 1.5);
  }

  // =========================================================================
  // 1. ANIMATED FRESNEL WATER (Lakes, Rivers, Dark Piers)
  // =========================================================================
  var WATER_VERT = [
    'precision highp float;',
    'uniform float uTime;',
    'uniform float uWaveAmp;',
    'uniform float uWaveScale;',
    'uniform float uWaveSpeed;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormalW;',
    'varying vec2 vUv;',
    'varying float vFogDist;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 worldBase = modelMatrix * vec4(position, 1.0);',
    '  float t = uTime * uWaveSpeed;',
    '  float px = worldBase.x * uWaveScale;',
    '  float pz = worldBase.z * uWaveScale;',
    '  float w1 = sin(px * 1.15 + t * 1.10 + pz * 0.35);',
    '  float w2 = cos(pz * 1.42 - t * 0.85 + px * 0.40);',
    '  float w3 = sin((px - pz) * 2.10 + t * 1.65) * 0.35;',
    '  float disp = (w1 + w2 * 0.75 + w3) * uWaveAmp;',
    '  worldBase.y += disp;',
    '  float dHx = (cos(px * 1.15 + t * 1.10 + pz * 0.35) * 1.15',
    '             - sin(pz * 1.42 - t * 0.85 + px * 0.40) * 0.30',
    '             + cos((px - pz) * 2.10 + t * 1.65) * 0.735) * uWaveAmp * uWaveScale;',
    '  float dHz = (cos(px * 1.15 + t * 1.10 + pz * 0.35) * 0.35',
    '             - sin(pz * 1.42 - t * 0.85 + px * 0.40) * 1.065',
    '             - cos((px - pz) * 2.10 + t * 1.65) * 0.735) * uWaveAmp * uWaveScale;',
    '  vNormalW = normalize(vec3(-dHx * 2.4, 1.0, -dHz * 2.4));',
    '  vWorldPos = worldBase.xyz;',
    '  vec4 mvPos = viewMatrix * worldBase;',
    '  vFogDist = -mvPos.z;',
    '  gl_Position = projectionMatrix * mvPos;',
    '}'
  ].join('\n');

  var WATER_FRAG = [
    'precision mediump float;',
    'uniform float uTime;',
    'uniform vec3 uDeepColor;',
    'uniform vec3 uShallowColor;',
    'uniform vec3 uSkyTint;',
    'uniform vec3 uLightDir;',
    'uniform vec3 uLightColor;',
    'uniform vec3 uLampPos;',
    'uniform vec3 uLampColor;',
    'uniform float uLampStrength;',
    'uniform float uFoamStrength;',
    'uniform float uOpacity;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform float uFlash;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormalW;',
    'varying vec2 vUv;',
    'varying float vFogDist;',
    'void main() {',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  float r1 = sin(vWorldPos.x * 3.8 + uTime * 1.9 + vWorldPos.z * 1.4) * 0.045;',
    '  float r2 = cos(vWorldPos.z * 4.5 - uTime * 1.5 - vWorldPos.x * 1.1) * 0.045;',
    '  vec3 N = normalize(vNormalW + vec3(r1, 0.0, r2));',
    '  float ndv = max(dot(N, V), 0.0);',
    '  float fresnel = pow(1.0 - ndv, 3.0);',
    '  vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(fresnel * 0.85 + 0.12, 0.0, 1.0));',
    '  baseCol = mix(baseCol, uSkyTint, fresnel * 0.55);',
    '  vec3 L = normalize(uLightDir);',
    '  vec3 H = normalize(L + V);',
    '  float specMoon = pow(max(dot(N, H), 0.0), 56.0);',
    '  vec3 col = baseCol + uLightColor * specMoon * (0.85 + uFlash * 1.4);',
    '  vec3 toLamp = uLampPos - vWorldPos;',
    '  float lampDist = length(toLamp) + 0.001;',
    '  vec3 L2 = toLamp / lampDist;',
    '  vec3 H2 = normalize(L2 + V);',
    '  float lampAtten = 1.0 / (1.0 + lampDist * lampDist * 0.055);',
    '  float specLamp = pow(max(dot(N, H2), 0.0), 28.0) * lampAtten * uLampStrength;',
    '  float diffLamp = max(dot(N, L2), 0.0) * lampAtten * uLampStrength * 0.28;',
    '  col += uLampColor * (specLamp * 1.15 + diffLamp);',
    '  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));',
    '  float foamNoise = 0.5 + 0.5 * sin(vWorldPos.x * 5.2 + uTime * 2.2) * cos(vWorldPos.z * 4.8 - uTime * 1.7);',
    '  float foam = smoothstep(0.11, 0.015, edgeDist) * smoothstep(0.35, 0.82, foamNoise) * uFoamStrength;',
    '  col += vec3(0.62, 0.74, 0.84) * foam * 0.45;',
    '  col += vec3(0.35, 0.48, 0.65) * uFlash * (0.25 + fresnel * 0.55);',
    '  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDist * vFogDist);',
    '  fogFactor = clamp(fogFactor, 0.0, 1.0);',
    '  col = mix(col, uFogColor, fogFactor);',
    '  gl_FragColor = vec4(col, uOpacity);',
    '}'
  ].join('\n');

  function createWater(opts) {
    opts = opts || {};
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uFogColor: shared.uFogColor,
        uFogDensity: shared.uFogDensity,
        uFlash: shared.uFlash,
        uWaveAmp: { value: opts.waveAmp !== undefined ? opts.waveAmp : 0.055 },
        uWaveScale: { value: opts.waveScale !== undefined ? opts.waveScale : 0.55 },
        uWaveSpeed: { value: opts.waveSpeed !== undefined ? opts.waveSpeed : 1.0 },
        uDeepColor: { value: toColor(opts.deepColor, 0x050e1a) },
        uShallowColor: { value: toColor(opts.shallowColor, 0x10283d) },
        uSkyTint: { value: toColor(opts.skyTint, 0x264462) },
        uLightDir: { value: toVec3(opts.lightDir, 0.25, 0.45, -0.85).normalize() },
        uLightColor: { value: toColor(opts.lightColor, 0x9ec9f2) },
        uLampPos: { value: toVec3(opts.lampPos, 0.0, 3.0, -18.0) },
        uLampColor: { value: toColor(opts.lampColor, 0xffb85c) },
        uLampStrength: { value: opts.lampStrength !== undefined ? opts.lampStrength : 1.25 },
        uFoamStrength: { value: opts.foamStrength !== undefined ? opts.foamStrength : 0.65 },
        uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.94 }
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: (opts.opacity !== undefined && opts.opacity < 0.99),
      depthWrite: true
    });
    _activeShaders.push(mat);
    return mat;
  }

  function createWaterMesh(width, depth, opts) {
    opts = opts || {};
    var segX = opts.segX || 22;
    var segZ = opts.segZ || 16;
    var geo = new THREE.PlaneGeometry(width || 28, depth || 20, segX, segZ);
    geo.rotateX(-Math.PI * 0.5);
    var mat = createWater(opts);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.userData.svtShaderMat = mat;
    return mesh;
  }

  // =========================================================================
  // 2. VOLUMETRIC LIGHT SHAFTS (God-Rays, Window Beams, Streetlamp Cones)
  // =========================================================================
  var SHAFT_VERT = [
    'precision highp float;',
    'varying vec2 vUv;',
    'varying vec3 vNormalW;',
    'varying vec3 vWorldPos;',
    'varying float vFogDist;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = worldPos.xyz;',
    '  vNormalW = normalize(mat3(modelMatrix) * normal);',
    '  vec4 mvPos = viewMatrix * worldPos;',
    '  vFogDist = -mvPos.z;',
    '  gl_Position = projectionMatrix * mvPos;',
    '}'
  ].join('\n');

  var SHAFT_FRAG = [
    'precision mediump float;',
    'uniform float uTime;',
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'uniform float uEdgePower;',
    'uniform float uDustSpeed;',
    'uniform float uFogDensity;',
    'varying vec2 vUv;',
    'varying vec3 vNormalW;',
    'varying vec3 vWorldPos;',
    'varying float vFogDist;',
    'void main() {',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  vec3 N = normalize(vNormalW);',
    '  float edge = pow(abs(dot(N, V)), uEdgePower);',
    '  float nearFade = smoothstep(0.0, 0.14, vUv.y);',
    '  float farFade = smoothstep(1.0, 0.12, vUv.y);',
    '  float sideFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);',
    '  float dust = 0.78 + 0.22 * sin(vUv.x * 16.0 + uTime * uDustSpeed) * sin(vUv.y * 8.0 - uTime * (uDustSpeed * 1.35));',
    '  float camFade = smoothstep(0.55, 2.2, vFogDist);',
    '  float fogAtten = exp(-uFogDensity * uFogDensity * vFogDist * vFogDist * 0.65);',
    '  float alpha = edge * nearFade * farFade * sideFade * dust * camFade * fogAtten * uOpacity;',
    '  if (alpha < 0.002) discard;',
    '  gl_FragColor = vec4(uColor * alpha, alpha);',
    '}'
  ].join('\n');

  function createLightShaft(opts) {
    opts = opts || {};
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uFogDensity: shared.uFogDensity,
        uColor: { value: toColor(opts.color, 0xffd594) },
        uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.16 },
        uEdgePower: { value: opts.edgePower !== undefined ? opts.edgePower : 1.55 },
        uDustSpeed: { value: opts.dustSpeed !== undefined ? opts.dustSpeed : 0.55 }
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    _activeShaders.push(mat);
    return mat;
  }

  function createLightConeMesh(topRadius, bottomRadius, height, opts) {
    opts = opts || {};
    var geo = new THREE.CylinderGeometry(
      topRadius !== undefined ? topRadius : 0.18,
      bottomRadius !== undefined ? bottomRadius : 2.1,
      height !== undefined ? height : 4.2,
      opts.radialSegments || 16,
      1,
      true
    );
    var mat = createLightShaft(opts);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.userData.svtShaderMat = mat;
    return mesh;
  }

  function createWindowBeamMesh(width, height, opts) {
    opts = opts || {};
    var geo = new THREE.PlaneGeometry(width || 2.2, height || 4.8, 1, 1);
    // For flat window shafts, lower edgePower so diagonal viewing stays softly visible
    var beamOpts = {
      color: opts.color !== undefined ? opts.color : 0xffe0a3,
      opacity: opts.opacity !== undefined ? opts.opacity : 0.22,
      edgePower: opts.edgePower !== undefined ? opts.edgePower : 0.65,
      dustSpeed: opts.dustSpeed !== undefined ? opts.dustSpeed : 0.45
    };
    var mat = createLightShaft(beamOpts);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.userData.svtShaderMat = mat;
    return mesh;
  }

  // =========================================================================
  // 3. DRIFTING GROUND-HUGGING MIST
  // =========================================================================
  var MIST_VERT = [
    'precision highp float;',
    'varying vec2 vUv;',
    'varying vec3 vWorldPos;',
    'varying float vCamDist;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = worldPos.xyz;',
    '  vec4 mvPos = viewMatrix * worldPos;',
    '  vCamDist = -mvPos.z;',
    '  gl_Position = projectionMatrix * mvPos;',
    '}'
  ].join('\n');

  var MIST_FRAG = [
    'precision mediump float;',
    'uniform float uTime;',
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'uniform float uSpeed;',
    'uniform float uScale;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform float uFlash;',
    'varying vec2 vUv;',
    'varying vec3 vWorldPos;',
    'varying float vCamDist;',
    'void main() {',
    '  vec2 p = vWorldPos.xz * uScale;',
    '  float t = uTime * uSpeed;',
    '  float n1 = sin(p.x * 1.3 + t) * cos(p.y * 1.1 - t * 0.7);',
    '  float n2 = sin(p.x * 2.4 - t * 0.8 + p.y * 1.7) * cos(p.y * 2.2 + t * 0.5);',
    '  float cloud = clamp(0.5 + 0.32 * n1 + 0.22 * n2, 0.0, 1.0);',
    '  cloud = smoothstep(0.22, 0.88, cloud);',
    '  float radial = smoothstep(0.5, 0.14, length(vUv - vec2(0.5, 0.5)));',
    '  float nearCam = smoothstep(1.3, 4.8, vCamDist);',
    '  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vCamDist * vCamDist);',
    '  fogFactor = clamp(fogFactor, 0.0, 1.0);',
    '  vec3 col = mix(uColor, uFogColor, fogFactor * 0.75);',
    '  col += vec3(0.28, 0.36, 0.48) * uFlash;',
    '  float alpha = cloud * radial * nearCam * uOpacity * (1.0 - fogFactor * 0.6);',
    '  if (alpha < 0.004) discard;',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  function createGroundMist(opts) {
    opts = opts || {};
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uFogColor: shared.uFogColor,
        uFogDensity: shared.uFogDensity,
        uFlash: shared.uFlash,
        uColor: { value: toColor(opts.color, 0x6280a6) },
        uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.24 },
        uSpeed: { value: opts.speed !== undefined ? opts.speed : 0.35 },
        uScale: { value: opts.scale !== undefined ? opts.scale : 0.38 }
      },
      vertexShader: MIST_VERT,
      fragmentShader: MIST_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    _activeShaders.push(mat);
    return mat;
  }

  function createMistLayer(count, bounds, opts) {
    var group = new THREE.Group();
    bounds = bounds || { xMin: -8, xMax: 8, zMin: -20, zMax: 0, yBase: 0.24 };
    var mat = createGroundMist(opts);
    var n = Math.min(count || 5, 8);
    var w = (opts && opts.planeW) || 12.0;
    var d = (opts && opts.planeD) || 8.0;
    var geo = new THREE.PlaneGeometry(w, d, 1, 1);
    geo.rotateX(-Math.PI * 0.5);
    for (var i = 0; i < n; i++) {
      var frac = n > 1 ? i / (n - 1) : 0.5;
      var m = new THREE.Mesh(geo, mat);
      m.position.set(
        bounds.xMin + (bounds.xMax - bounds.xMin) * (((i * 0.618033) % 1.0)),
        (bounds.yBase || 0.24) + (i % 3) * 0.14,
        bounds.zMin + (bounds.zMax - bounds.zMin) * frac
      );
      m.rotation.y = (i * 0.9) % Math.PI;
      group.add(m);
    }
    group.userData.svtShaderMat = mat;
    return group;
  }

  // =========================================================================
  // 4. ANOMALY MIRROR / PORTAL / RIFT DISTORTION
  // =========================================================================
  var ANOMALY_VERT = [
    'precision highp float;',
    'varying vec2 vUv;',
    'varying vec3 vNormalW;',
    'varying vec3 vWorldPos;',
    'varying float vFogDist;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = worldPos.xyz;',
    '  vNormalW = normalize(mat3(modelMatrix) * normal);',
    '  vec4 mvPos = viewMatrix * worldPos;',
    '  vFogDist = -mvPos.z;',
    '  gl_Position = projectionMatrix * mvPos;',
    '}'
  ].join('\n');

  var ANOMALY_FRAG = [
    'precision mediump float;',
    'uniform float uTime;',
    'uniform float uIntensity;',
    'uniform float uSpeed;',
    'uniform vec3 uColorA;',
    'uniform vec3 uColorB;',
    'uniform vec3 uRimColor;',
    'uniform float uOpacity;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'varying vec2 vUv;',
    'varying vec3 vNormalW;',
    'varying vec3 vWorldPos;',
    'varying float vFogDist;',
    'void main() {',
    '  vec2 c = vUv - vec2(0.5, 0.5);',
    '  float dist = length(c);',
    '  float t = uTime * uSpeed;',
    '  float ripple = sin(dist * 28.0 - t * 4.2) * 0.5 + 0.5;',
    '  float ripple2 = cos((c.x * 16.0 - c.y * 12.0) + t * 2.6) * 0.5 + 0.5;',
    '  float chromaR = sin((dist + 0.012 * uIntensity) * 28.0 - t * 4.2);',
    '  float chromaB = sin((dist - 0.012 * uIntensity) * 28.0 - t * 4.2);',
    '  vec3 baseCol = mix(uColorA, uColorB, ripple * 0.65 + ripple2 * 0.35);',
    '  baseCol.r += chromaR * 0.16 * uIntensity;',
    '  baseCol.b += chromaB * 0.22 * uIntensity;',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  vec3 N = normalize(vNormalW);',
    '  float rim = pow(1.0 - abs(dot(N, V)), 2.2);',
    '  float edgeFrame = smoothstep(0.49, 0.32, max(abs(c.x), abs(c.y)));',
    '  float borderGlow = smoothstep(0.32, 0.49, max(abs(c.x), abs(c.y)));',
    '  vec3 col = baseCol + uRimColor * (rim * 0.55 + borderGlow * 0.75) * (0.4 + 0.6 * uIntensity);',
    '  float frostStreak = smoothstep(0.62, 0.96, sin(vUv.x * 22.0 + ripple * 2.0) * cos(vUv.y * 18.0 - t * 0.8));',
    '  col += uRimColor * frostStreak * 0.22 * uIntensity;',
    '  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDist * vFogDist);',
    '  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));',
    '  float alpha = clamp((0.12 + 0.72 * uIntensity) * (0.55 + 0.45 * ripple) * uOpacity, 0.0, 0.96);',
    '  alpha = max(alpha, borderGlow * 0.45 * uIntensity * uOpacity);',
    '  alpha *= clamp(edgeFrame + 0.35, 0.0, 1.0);',
    '  if (alpha < 0.005) discard;',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  function createAnomalyGlass(opts) {
    opts = opts || {};
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uFogColor: shared.uFogColor,
        uFogDensity: shared.uFogDensity,
        uIntensity: { value: opts.intensity !== undefined ? opts.intensity : 0.75 },
        uSpeed: { value: opts.speed !== undefined ? opts.speed : 1.0 },
        uColorA: { value: toColor(opts.colorA, 0x0a1c30) },
        uColorB: { value: toColor(opts.colorB, 0x245a7c) },
        uRimColor: { value: toColor(opts.rimColor, 0x9be2ff) },
        uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.85 }
      },
      vertexShader: ANOMALY_VERT,
      fragmentShader: ANOMALY_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    _activeShaders.push(mat);
    return mat;
  }

  // =========================================================================
  // 5. ORGANIC CAMPFIRE / TORCH / CANDLE FLAME
  // =========================================================================
  var FLAME_VERT = [
    'precision highp float;',
    'uniform float uTime;',
    'uniform float uSway;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  vec3 pos = position;',
    '  float h = uv.y;',
    '  pos.x += sin(uTime * 7.5 + pos.y * 5.0) * h * h * uSway;',
    '  pos.z += cos(uTime * 6.2 + pos.y * 4.5) * h * h * (uSway * 0.75);',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);',
    '}'
  ].join('\n');

  var FLAME_FRAG = [
    'precision mediump float;',
    'uniform float uTime;',
    'uniform vec3 uCoreColor;',
    'uniform vec3 uOuterColor;',
    'uniform float uOpacity;',
    'varying vec2 vUv;',
    'void main() {',
    '  float x = (vUv.x - 0.5) * 2.0;',
    '  float y = vUv.y;',
    '  float flicker = sin(y * 9.0 - uTime * 11.0) * 0.08 * y;',
    '  float width = mix(0.85, 0.05, pow(y, 0.75));',
    '  float shape = 1.0 - smoothstep(width * 0.45, width, abs(x + flicker));',
    '  float vertFade = smoothstep(0.0, 0.16, y) * smoothstep(1.0, 0.25, y);',
    '  float mask = shape * vertFade;',
    '  if (mask < 0.01) discard;',
    '  float core = smoothstep(0.45, 0.0, abs(x + flicker)) * smoothstep(0.65, 0.08, y);',
    '  vec3 col = mix(uOuterColor, uCoreColor, clamp(core, 0.0, 1.0));',
    '  gl_FragColor = vec4(col * mask, mask * uOpacity);',
    '}'
  ].join('\n');

  function createFlame(opts) {
    opts = opts || {};
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uSway: { value: opts.sway !== undefined ? opts.sway : 0.11 },
        uCoreColor: { value: toColor(opts.coreColor, 0xfff5c2) },
        uOuterColor: { value: toColor(opts.outerColor, 0xff6a1a) },
        uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 0.92 }
      },
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    _activeShaders.push(mat);
    return mat;
  }

  function createFlameMesh(width, height, opts) {
    var group = new THREE.Group();
    var mat = createFlame(opts);
    var geo = new THREE.PlaneGeometry(width || 0.55, height || 0.95, 2, 6);
    geo.translate(0, (height || 0.95) * 0.5, 0);
    for (var i = 0; i < 3; i++) {
      var m = new THREE.Mesh(geo, mat);
      m.rotation.y = (Math.PI / 3.0) * i;
      group.add(m);
    }
    group.userData.svtShaderMat = mat;
    return group;
  }

  // =========================================================================
  // 6. ATMOSPHERIC GRADIENT SKY DOME (Moon/Sun Halo, Clouds, Stars, Storm)
  // =========================================================================
  var SKY_VERT = [
    'precision highp float;',
    'varying vec3 vDir;',
    'void main() {',
    '  vDir = normalize(position);',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var SKY_FRAG = [
    'precision mediump float;',
    'uniform float uTime;',
    'uniform vec3 uZenithColor;',
    'uniform vec3 uMidColor;',
    'uniform vec3 uHorizonColor;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform float uHaloPower;',
    'uniform float uCloudStrength;',
    'uniform float uStarStrength;',
    'uniform float uFlash;',
    'varying vec3 vDir;',
    'float hash21(vec2 p) {',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    'void main() {',
    '  vec3 d = normalize(vDir);',
    '  float h = clamp(d.y, 0.0, 1.0);',
    '  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.02, 0.34, h));',
    '  col = mix(col, uZenithColor, smoothstep(0.28, 0.85, h));',
    '  vec2 skyUv = d.xz / (h + 0.22);',
    '  float c1 = sin(skyUv.x * 1.4 + uTime * 0.04) * cos(skyUv.y * 1.1 - uTime * 0.03);',
    '  float c2 = sin(skyUv.x * 2.9 - uTime * 0.06 + skyUv.y * 1.6);',
    '  float clouds = smoothstep(0.15, 0.85, 0.5 + 0.32 * c1 + 0.22 * c2);',
    '  float cloudMask = smoothstep(0.05, 0.32, h) * smoothstep(0.95, 0.45, h);',
    '  col = mix(col, mix(uMidColor, uSunColor, 0.18) + vec3(0.06, 0.08, 0.12), clouds * cloudMask * uCloudStrength);',
    '  float sunDot = max(dot(d, normalize(uSunDir)), 0.0);',
    '  float halo = pow(sunDot, uHaloPower);',
    '  float disc = smoothstep(0.9965, 0.9992, sunDot);',
    '  col += uSunColor * (halo * 0.55 + disc * 1.15);',
    '  if (uStarStrength > 0.01 && h > 0.14) {',
    '    vec2 cell = floor(skyUv * 26.0);',
    '    float rnd = hash21(cell);',
    '    if (rnd > 0.965) {',
    '      vec2 local = fract(skyUv * 26.0) - vec2(0.5, 0.5);',
    '      float star = smoothstep(0.24, 0.02, length(local));',
    '      float tw = 0.65 + 0.35 * sin(uTime * 2.4 + rnd * 90.0);',
    '      col += vec3(0.85, 0.92, 1.0) * star * tw * uStarStrength * smoothstep(0.14, 0.42, h);',
    '    }',
    '  }',
    '  col += vec3(0.32, 0.42, 0.58) * uFlash * (0.45 + clouds * 0.75);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function createSkyDome(opts) {
    opts = opts || {};
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uFlash: shared.uFlash,
        uZenithColor: { value: toColor(opts.zenithColor, 0x040914) },
        uMidColor: { value: toColor(opts.midColor, 0x0d1d34) },
        uHorizonColor: { value: toColor(opts.horizonColor, 0x16263c) },
        uSunDir: { value: toVec3(opts.sunDir, -0.25, 0.36, -0.90).normalize() },
        uSunColor: { value: toColor(opts.sunColor, 0xb8d8ff) },
        uHaloPower: { value: opts.haloPower !== undefined ? opts.haloPower : 14.0 },
        uCloudStrength: { value: opts.cloudStrength !== undefined ? opts.cloudStrength : 0.35 },
        uStarStrength: { value: opts.starStrength !== undefined ? opts.starStrength : 0.65 }
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false
    });
    _activeShaders.push(mat);
    return mat;
  }

  function createSkyDomeMesh(radius, opts) {
    var geo = new THREE.SphereGeometry(radius || 68, 20, 14);
    var mat = createSkyDome(opts);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.userData.svtShaderMat = mat;
    return mesh;
  }

  global.SVTShaders = {
    version: '1.0.0',
    shared: shared,
    update: update,
    syncFog: syncFog,
    setFlash: setFlash,
    createWater: createWater,
    createWaterMesh: createWaterMesh,
    createLightShaft: createLightShaft,
    createLightConeMesh: createLightConeMesh,
    createWindowBeamMesh: createWindowBeamMesh,
    createGroundMist: createGroundMist,
    createMistLayer: createMistLayer,
    createAnomalyGlass: createAnomalyGlass,
    createFlame: createFlame,
    createFlameMesh: createFlameMesh,
    createSkyDome: createSkyDome,
    createSkyDomeMesh: createSkyDomeMesh
  };
})(window);
