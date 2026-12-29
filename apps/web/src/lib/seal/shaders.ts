/**
 * GLSL for the seal. One instanced cube, six target layouts as attributes,
 * and a per-cube staggered mix between the two layouts either side of the
 * current chapter. All motion happens here; the CPU only moves uniforms.
 */
export const vertexShader = /* glsl */ `
  attribute vec4 aDigest;
  attribute vec4 aSheet;
  attribute vec4 aSignature;
  attribute vec4 aChain;
  attribute vec4 aEnvelope;
  attribute vec4 aField;
  attribute vec2 aSeed;

  uniform int uFrom;
  uniform int uTo;
  uniform float uMix;
  uniform mat4 uFromMatrix;
  uniform mat4 uToMatrix;
  uniform vec3 uScales[6];
  uniform sampler2D uBits;
  uniform vec2 uHalfView;
  uniform float uContentHalf;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec3 uPointer;
  uniform float uRadius;
  uniform vec3 uPulse;
  uniform float uIntro;

  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vTint;
  varying float vHeat;
  varying float vShade;
  varying float vFade;

  const float PI = 3.14159265;

  mat3 rotation(float a, float b) {
    float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
    return mat3(cb, 0.0, -sb, 0.0, 1.0, 0.0, sb, 0.0, cb)
         * mat3(1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca);
  }

  // Fills center (world), size, tint, heat and shade for one layout.
  void place(int id, mat4 frame, out vec3 center, out vec3 size, out float tint,
             out float heat, out float shade, out float fade) {
    size = uScales[id];
    heat = 0.0;
    shade = 1.0;
    fade = 0.0;
    if (id == 5) {
      // Dust: lives in the viewport, not on a stage. Near cubes scroll faster.
      float depth = aField.z * 0.5 + 0.5;
      float y = aField.y + uScroll * mix(0.12, 0.6, depth);
      y = mod(y + 1.0, 2.0) - 1.0;
      // Kept to the page gutters so it never sits behind copy; screens
      // with no gutter get no dust.
      float gutter = uHalfView.x - uContentHalf;
      float x = sign(aField.x) * (uContentHalf + 0.12 + abs(aField.x) * gutter);
      float z = mix(-3.0, 0.6, depth);
      // Undo perspective, so the gutter edge holds at every depth.
      center = vec3(vec2(x, y * uHalfView.y * 1.25) * (cameraPosition.z - z) / cameraPosition.z, z);
      size *= step(aSeed.x, 0.12) * step(0.3, gutter) * mix(0.5, 1.5, depth);
      size.y *= 1.0 + min(abs(uVelocity) * 5.0, 9.0) * depth;
      tint = aField.w;
      fade = mix(0.72, 0.35, depth);
      return;
    }
    vec3 local;
    if (id == 0) {
      int pillar = gl_InstanceID / 12;
      vec4 bit = texelFetch(uBits, ivec2(pillar % 16, pillar / 16), 0);
      float height = mix(2.0, 12.0, bit.r) * uIntro;
      local = aDigest.xyz;
      local.y += sin(uTime * 1.1 + local.x * 3.0 + local.z * 2.2) * 0.018;
      size *= clamp(height - aDigest.w, 0.0, 1.0);
      tint = bit.r * smoothstep(1.0, 9.0, aDigest.w);
      heat = bit.g;
      shade = mix(0.6, 1.0, smoothstep(0.0, 8.0, aDigest.w));
    } else {
      vec4 target = id == 1 ? aSheet : id == 2 ? aSignature : id == 3 ? aChain : aEnvelope;
      local = target.xyz;
      tint = target.w;
    }
    center = (frame * vec4(local, 1.0)).xyz;
    size *= length(frame[0].xyz);
  }

  void main() {
    vec3 a, b, sizeA, sizeB;
    float tintA, tintB, heatA, heatB, shadeA, shadeB, fadeA, fadeB;
    place(uFrom, uFromMatrix, a, sizeA, tintA, heatA, shadeA, fadeA);
    place(uTo, uToMatrix, b, sizeB, tintB, heatB, shadeB, fadeB);

    // The signature is written, so its cubes leave in stroke order.
    float order = uTo == 2 ? aSeed.y : aSeed.x;
    float t = smoothstep(0.0, 1.0, clamp(uMix * 1.65 - order * 0.65, 0.0, 1.0));
    float flight = sin(t * PI);

    vec3 center = mix(a, b, t);
    vec3 size = mix(sizeA, sizeB, t);
    float swirl = aSeed.y * 40.0 + uTime * 0.4 + t * 4.0;
    center += vec3(cos(swirl), sin(swirl * 1.3), sin(swirl)) * flight * uRadius * (0.15 + aSeed.x * 0.4);

    // The cursor lifts cubes toward the viewer and parts them.
    vec2 away = center.xy - uPointer.xy;
    float reach = uRadius * 0.34;
    float push = exp(-dot(away, away) / (reach * reach)) * uPointer.z;
    center += vec3(normalize(away + 0.0001) * 0.05, 0.22) * push * uRadius;

    // A click or an edit sends one ring outward.
    float ring = (distance(center.xy, uPulse.xy) - uPulse.z * uRadius * 1.9) / (uRadius * 0.16);
    float wave = exp(-ring * ring) * exp(-uPulse.z * 2.2);
    center.z += wave * uRadius * 0.3;
    center.y += wave * uRadius * 0.07;

    mat3 frameA = uFrom == 5 ? mat3(1.0) : mat3(uFromMatrix) / length(uFromMatrix[0].xyz);
    mat3 frameB = uTo == 5 ? mat3(1.0) : mat3(uToMatrix) / length(uToMatrix[0].xyz);
    float loose = max(flight, mix(uFrom == 5 ? 1.0 : 0.0, uTo == 5 ? 1.0 : 0.0, t));
    float calm = 1.0 - min(abs(uVelocity) * 3.0, 1.0);
    mat3 tumble = rotation(aSeed.x * 40.0 * loose * calm, aSeed.y * 30.0 * loose * calm);
    mat3 frame = t < 0.5 ? frameA : frameB;
    mat3 turn = frame * tumble;

    vNormal = turn * normal;
    vUv = uv;
    vTint = mix(tintA, tintB, t);
    vHeat = clamp(mix(heatA, heatB, t) + wave * 0.9 + push * 0.12, 0.0, 1.0);
    vShade = mix(shadeA, shadeB, t);
    vFade = mix(fadeA, fadeB, t);

    vec3 world = center + turn * (position * size);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

export const fragmentShader = /* glsl */ `
  uniform vec3 uPaper;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uShadow;
  uniform vec3 uBackground;

  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vTint;
  varying float vHeat;
  varying float vShade;
  varying float vFade;

  void main() {
    vec3 normal = normalize(vNormal);
    float key = max(dot(normal, normalize(vec3(-0.45, 0.85, 0.6))), 0.0);
    float fill = max(dot(normal, normalize(vec3(0.7, 0.1, 0.5))), 0.0);
    float light = (0.42 + key * 0.62 + fill * 0.2) * vShade;

    vec3 base = mix(uPaper, uPrimary, clamp(vTint, 0.0, 1.0));
    base = mix(base, uAccent, clamp(max(vTint - 1.0, vHeat), 0.0, 1.0));
    vec3 color = mix(uShadow, base, clamp(light, 0.0, 1.0)) + base * max(light - 1.0, 0.0) * 0.6;

    // A machined edge, so touching cubes still read as separate.
    vec2 rim = min(vUv, 1.0 - vUv);
    float edge = 1.0 - smoothstep(0.0, 0.09, min(rim.x, rim.y));
    color = mix(color, color * 1.18 + 0.02, edge * 0.5);

    gl_FragColor = vec4(mix(color, uBackground, vFade), 1.0);
  }
`;
