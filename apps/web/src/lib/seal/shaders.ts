/**
 * GLSL for the seal. One instanced cube, six target layouts as attributes,
 * and a per-cube staggered mix between the two layouts either side of the
 * current chapter. All motion happens here; the CPU only moves uniforms.
 */
export const vertexShader = /* glsl */ `
  attribute vec3 aCorner;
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
  uniform mat4 uLightMatrix;

  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLight;
  varying float vTint;
  varying float vHeat;
  varying float vTone;
  varying float vPillar;
  varying float vRise;
  varying float vFade;

  const float PI = 3.14159265;

  mat3 rotation(float a, float b) {
    float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
    return mat3(cb, 0.0, -sb, 0.0, 1.0, 0.0, sb, 0.0, cb)
         * mat3(1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca);
  }

  // Fills center (world), size, tint, heat and shade for one layout.
  void place(int id, mat4 frame, out vec3 center, out vec3 size, out float tint,
             out float heat, out float pillar, out float fade) {
    size = uScales[id];
    heat = 0.0;
    pillar = 0.0;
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
      int id256 = gl_InstanceID / 12;
      vec4 bit = texelFetch(uBits, ivec2(id256 % 16, id256 / 16), 0);
      // A one stands tall, a zero stays a low tile. The small variation
      // between tall pillars is only there to make a skyline.
      float vary = fract(sin(float(id256) * 12.9898) * 43758.5453);
      float height = mix(0.06, 0.17 + vary * vary * 0.34, bit.r * uIntro);
      height += sin(uTime * 1.1 + aDigest.x * 3.0 + aDigest.z * 2.2) * 0.012 * bit.r;
      local = vec3(aDigest.x, -0.16 + height * mix(aDigest.y, 0.5, aDigest.w), aDigest.z);
      size = vec3(size.x, height, size.z) * aDigest.w;
      tint = bit.r;
      heat = bit.g;
      pillar = 1.0;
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
    float tintA, tintB, heatA, heatB, pillarA, pillarB, fadeA, fadeB;
    place(uFrom, uFromMatrix, a, sizeA, tintA, heatA, pillarA, fadeA);
    place(uTo, uToMatrix, b, sizeB, tintB, heatB, pillarB, fadeB);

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

    // Constant-radius bevel: inset the corner, then push out by the normal.
    float bevel = min(size.x, min(size.y, size.z)) * 0.17;
    vec3 world = center + turn * (aCorner * (size * 0.5 - bevel) + normal * bevel);

    vNormal = turn * normal;
    vWorld = world;
    vLight = (uLightMatrix * vec4(world + vNormal * uRadius * 0.012, 1.0)).xyz * 0.5 + 0.5;
    vTint = mix(tintA, tintB, t);
    vHeat = clamp(mix(heatA, heatB, t) + wave * 0.9 + push * 0.1, 0.0, 1.0);
    vTone = fract(aSeed.x * 7.0 + float(gl_InstanceID / 12) * 0.618);
    vPillar = mix(pillarA, pillarB, t);
    vRise = aCorner.y * 0.5 + 0.5;
    vFade = mix(fadeA, fadeB, t);

#ifdef SHADOW_PASS
    gl_Position = uLightMatrix * vec4(world, 1.0);
#else
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#endif
  }
`;

/** Soft shadow lookup shared by the cubes and the ground under them. */
const shadowLookup = /* glsl */ `
  uniform highp sampler2D uShadowMap;

  // 0 in shadow, 1 lit. Sixteen taps on a spiral, turned per pixel.
  float lit(vec3 at, float spread) {
    if (any(lessThan(at, vec3(0.0))) || any(greaterThan(at, vec3(1.0)))) return 1.0;
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
    float sum = 0.0;
    for (int i = 0; i < 16; i++) {
      float r = sqrt((float(i) + 0.5) / 16.0) * spread;
      float a = float(i) * 2.3999632 + turn;
      sum += step(at.z, texture2D(uShadowMap, at.xy + vec2(cos(a), sin(a)) * r).r);
    }
    return sum / 16.0;
  }
`;

export const fragmentShader = /* glsl */ `
  uniform vec3 uPaper;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uAmbient;
  uniform vec3 uBackground;
  uniform vec3 uLightDirection;
  uniform float uGloss;
  uniform float uFill;
  uniform float uCrevice;

  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLight;
  varying float vTint;
  varying float vHeat;
  varying float vTone;
  varying float vPillar;
  varying float vRise;
  varying float vFade;

  ${shadowLookup}

  vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 paper = toLinear(uPaper);
    vec3 primary = toLinear(uPrimary);

    // Pillars run from paper at the foot to full color at the cap. Tones
    // shift toward sky, not toward white, which would turn them lavender.
    vec3 sky3 = primary * vec3(1.0, 1.9, 1.25) + vec3(0.0, 0.03, 0.04);
    vec3 tone = mix(primary, sky3, vTone * vTone * vPillar);
    float amount = clamp(vTint, 0.0, 1.0) * mix(1.0, smoothstep(0.1, 0.75, vRise), vPillar);
    vec3 base = mix(paper, tone, amount);
    base = mix(base, toLinear(uAccent), clamp(max(vTint - 1.0, smoothstep(0.12, 0.5, vHeat)), 0.0, 1.0));

    // Key light with shadow, over a sky-to-ground ambient.
    float facing = dot(normal, uLightDirection);
    float key = max(facing, 0.0) * mix(lit(vLight, 0.006), 1.0, vFade);
    float sky = normal.y * 0.5 + 0.5;
    float crevice = mix(1.0, mix(uCrevice, 1.0, vRise), vPillar);
    vec3 ambient = mix(toLinear(uAmbient), vec3(1.0), 0.35 + 0.5 * sky) * crevice;
    vec3 color = base * (ambient * uFill + key * 0.55);

    // Satin finish: a tight highlight, plus a soft sheen at grazing angles.
    vec3 halfway = normalize(uLightDirection + view);
    float shine = pow(max(dot(normal, halfway), 0.0), 60.0) * key;
    float fresnel = pow(1.0 - max(dot(normal, view), 0.0), 4.0);
    color += (shine * 0.55 + fresnel * 0.16 * crevice) * uGloss;

    color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mix(color, uBackground, vFade), 1.0);
  }
`;

/** Depth only; the shadow target's depth texture is what gets read. */
export const shadowFragmentShader = /* glsl */ `
  void main() { gl_FragColor = vec4(1.0); }
`;

/** The surface the digest stands on: invisible except for its shadow. */
export const groundVertexShader = /* glsl */ `
  uniform mat4 uLightMatrix;
  varying vec3 vLight;
  varying vec2 vPlane;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPlane = position.xz;
    vLight = (uLightMatrix * world).xyz * 0.5 + 0.5;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const groundFragmentShader = /* glsl */ `
  uniform vec3 uGroundColor;
  uniform float uGroundAlpha;
  varying vec3 vLight;
  varying vec2 vPlane;
  ${shadowLookup}
  void main() {
    // A cast shadow, plus the contact darkening right under the slab.
    float thrown = 1.0 - lit(vLight, 0.035);
    vec2 past = max(abs(vPlane) - 0.72, 0.0);
    float contact = exp(-dot(past, past) * 60.0) * 0.45;
    float fade = 1.0 - smoothstep(0.9, 1.5, length(vPlane));
    gl_FragColor = vec4(uGroundColor, max(thrown, contact) * fade * uGroundAlpha);
  }
`;
