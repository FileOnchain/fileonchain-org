import { CUBE_COUNT } from "./layouts";

/**
 * GLSL for the seal. One instanced beveled box; where it sits, how it is
 * stretched, and what it is made of come from a data texture, one block
 * per layout. The vertex shader mixes the two layouts either side of the
 * current chapter with a per-cube delay. The CPU only moves uniforms.
 */
export const vertexShader = /* glsl */ `
  attribute vec3 aCorner;
  attribute vec2 aSeed;

  uniform highp sampler2D uShapes;
  uniform int uFrom;
  uniform int uTo;
  uniform float uMix;
  uniform mat4 uFromMatrix;
  uniform mat4 uToMatrix;
  uniform sampler2D uBits;
  uniform vec2 uHalfView;
  uniform float uContentHalf;
  uniform float uTime;
  uniform float uSpin;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec3 uPointer;
  uniform float uRadius;
  uniform vec3 uPulse;
  uniform float uIntro;
  uniform mat4 uLightMatrix;

  // Centroid: thin bevels must not read a normal from outside themselves.
  centroid varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLight;
  varying float vTint;
  varying float vHeat;
  varying float vTone;
  varying float vBlade;
  varying float vRise;
  varying float vFade;

  const float PI = 3.14159265;
  const int COLUMNS = 128;

  struct Placed {
    vec3 center;
    vec3 size;
    mat3 basis;
    float tint;
    float heat;
    float blade;
    float fade;
    float rigid;
  };

  mat3 aroundY(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  }
  mat3 aroundZ(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0);
  }
  mat3 aroundX(float a) {
    float c = cos(a), s = sin(a);
    return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
  }
  // A box looks the same after half a turn, so keep angles small: then
  // two orientations are never opposite and can be mixed directly.
  float half_turn(float a) { return a - PI * floor(a / PI + 0.5); }

  vec4 shape(int layoutId, int part) {
    int texel = (layoutId * ${CUBE_COUNT} + gl_InstanceID) * 2 + part;
    return texelFetch(uShapes, ivec2(texel % COLUMNS, texel / COLUMNS), 0);
  }

  Placed place(int id, mat4 frame) {
    vec4 first = shape(id, 0);
    vec4 second = shape(id, 1);
    Placed p;
    p.size = second.xyz;
    p.tint = first.w;
    p.heat = 0.0;
    p.blade = 0.0;
    p.fade = 0.0;
    p.rigid = 0.0;
    p.basis = mat3(1.0);

    if (id == 5) {
      // Dust: lives in the viewport, not on a stage. Near cubes scroll
      // faster. Kept to the page gutters so it never sits behind copy;
      // screens with no gutter get no dust.
      float depth = first.z * 0.5 + 0.5;
      float y = mod(first.y + uScroll * mix(0.12, 0.6, depth) + 1.0, 2.0) - 1.0;
      float gutter = uHalfView.x - uContentHalf;
      float x = sign(first.x) * (uContentHalf + 0.12 + abs(first.x) * gutter);
      float z = mix(-3.0, 0.6, depth);
      // Undo perspective, so the gutter edge holds at every depth.
      p.center = vec3(vec2(x, y * uHalfView.y * 1.25) * (cameraPosition.z - z) / cameraPosition.z, z);
      p.size *= step(aSeed.x, 0.1) * step(0.3, gutter) * mix(0.5, 1.5, depth);
      p.size.y *= 1.0 + min(abs(uVelocity) * 5.0, 9.0) * depth;
      p.fade = mix(0.72, 0.3, depth);
      return p;
    }

    vec3 local = first.xyz;
    mat3 turn;
    if (id == 0) {
      // The seal is polar: radius, height, and the speed of its ring.
      float angle = second.w + uSpin * first.z;
      float y = first.y;
      // Bezel, track, and hub are one machined part; only blades react.
      p.rigid = gl_InstanceID < 256 ? 0.0 : 1.0;
      if (gl_InstanceID < 256) {
        vec4 bit = texelFetch(uBits, ivec2(gl_InstanceID % 16, gl_InstanceID / 16), 0);
        // A one stands up, a zero stays a low key. Inner rings stand
        // taller, which gives the crown; the rest is a slow swell.
        float crown = mix(0.34, 0.15, (first.x - 0.3) / 0.42);
        float swell = sin(second.w * 3.0 + first.x * 9.0 + uTime * 0.7) * 0.025;
        float height = mix(0.03, crown + swell, bit.r * uIntro);
        p.size.y = height;
        y = -0.16 + height * 0.5;
        p.tint = bit.r;
        p.heat = bit.g;
        p.blade = 1.0;
      }
      local = vec3(sin(angle) * first.x, y, cos(angle) * first.x);
      turn = aroundY(half_turn(angle));
    } else {
      turn = aroundZ(half_turn(second.w));
    }
    float zoom = length(frame[0].xyz);
    p.center = (frame * vec4(local, 1.0)).xyz;
    p.basis = mat3(frame) / zoom * turn;
    p.size *= zoom;
    return p;
  }

  void main() {
    Placed a = place(uFrom, uFromMatrix);
    Placed b = place(uTo, uToMatrix);

    // The signature is written, so its cubes leave in stroke order.
    float order = uTo == 2 ? aSeed.y : aSeed.x;
    float t = smoothstep(0.0, 1.0, clamp(uMix * 1.65 - order * 0.65, 0.0, 1.0));
    float flight = sin(t * PI);

    vec3 center = mix(a.center, b.center, t);
    vec3 size = mix(a.size, b.size, t);
    // Pages fold away early and unfold late, so no panel flies across.
    vec3 widest = max(a.size, b.size) / uRadius;
    float page = smoothstep(0.3, 0.8, max(widest.x, widest.y));
    size *= mix(1.0, pow(1.0 - flight, 3.0), page);
    float swirl = aSeed.y * 40.0 + uTime * 0.4 + t * 4.0;
    center += vec3(cos(swirl), sin(swirl * 1.3), sin(swirl)) * flight * uRadius * (0.12 + aSeed.x * 0.34);

    // The cursor lifts small parts toward the viewer; pages stay put.
    float light_part = (1.0 - page) * (1.0 - mix(a.rigid, b.rigid, t));
    vec2 away = center.xy - uPointer.xy;
    float reach = uRadius * 0.3;
    float push = exp(-dot(away, away) / (reach * reach)) * uPointer.z * light_part;
    center += vec3(normalize(away + 0.0001) * 0.03, 0.12) * push * uRadius;

    // A click or an edit sends one ring outward.
    float ring = (distance(center.xy, uPulse.xy) - uPulse.z * uRadius * 1.9) / (uRadius * 0.16);
    float wave = exp(-ring * ring) * exp(-uPulse.z * 2.2) * light_part;
    center.z += wave * uRadius * 0.16;
    center.y += wave * uRadius * 0.05;

    vec3 e0 = normalize(mix(a.basis[0], b.basis[0], t));
    vec3 e1 = mix(a.basis[1], b.basis[1], t);
    e1 = normalize(e1 - e0 * dot(e0, e1));
    float loose = max(flight * (1.0 - page), mix(uFrom == 5 ? 1.0 : 0.0, uTo == 5 ? 1.0 : 0.0, t));
    loose *= 1.0 - min(abs(uVelocity) * 3.0, 1.0);
    mat3 turn = mat3(e0, e1, cross(e0, e1)) * aroundY(aSeed.y * 30.0 * loose) * aroundX(aSeed.x * 40.0 * loose);

    // Constant-radius bevel: inset the corner, then push out by the normal.
    float bevel = min(size.x, min(size.y, size.z)) * 0.3;
    vec3 world = center + turn * (aCorner * (size * 0.5 - bevel) + normal * bevel);

    vNormal = turn * normal;
    vWorld = world;
    vLight = (uLightMatrix * vec4(world + vNormal * uRadius * 0.008, 1.0)).xyz * 0.5 + 0.5;
    vTint = mix(a.tint, b.tint, t);
    vHeat = clamp(mix(a.heat, b.heat, t) + wave * 0.9, 0.0, 1.0);
    vTone = aSeed.x;
    vBlade = mix(a.blade, b.blade, t);
    vRise = aCorner.y * 0.5 + 0.5;
    vFade = mix(a.fade, b.fade, t);

#ifdef SHADOW_PASS
    gl_Position = uLightMatrix * vec4(world, 1.0);
#else
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#endif
  }
`;

/** Soft shadow lookup shared by everything that receives one. */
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
  uniform vec3 uBackground;
  uniform vec3 uSky;
  uniform vec3 uFloor;
  uniform float uStudio;
  uniform float uKey;
  uniform vec3 uLightDirection;

  // Centroid: thin bevels must not read a normal from outside themselves.
  centroid varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLight;
  varying float vTint;
  varying float vHeat;
  varying float vTone;
  varying float vBlade;
  varying float vRise;
  varying float vFade;

  ${shadowLookup}

  vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

  float softbox(vec3 dir, vec3 at, vec3 right, vec2 extent, float blur) {
    vec3 up = cross(at, right);
    float facing = dot(dir, at);
    vec2 p = vec2(dot(dir, right), dot(dir, up)) / max(facing, 0.05);
    vec2 inside = smoothstep(extent + blur, extent - blur, abs(p));
    return inside.x * inside.y * step(0.0, facing);
  }

  // The photo studio the materials reflect: a graded room, one large
  // softbox overhead, a tall strip light to the right, a dark horizon.
  vec3 studio(vec3 dir, float rough) {
    float up = dir.y * 0.5 + 0.5;
    vec3 room = mix(uFloor, uSky, smoothstep(0.15, 0.95, up));
    room *= 1.0 - 0.45 * exp(-pow((dir.y + 0.08) / (0.16 + rough), 2.0)) * (1.0 - rough);
    float blur = 0.06 + rough * 0.6;
    float boxes = softbox(dir, normalize(vec3(-0.45, 0.8, 0.4)), normalize(vec3(0.87, 0.49, 0.0)), vec2(0.55, 0.3), blur)
      + 0.7 * softbox(dir, normalize(vec3(0.85, 0.25, 0.45)), normalize(vec3(-0.47, 0.0, 0.88)), vec2(0.12, 0.9), blur);
    return room + boxes * uStudio * (1.0 - rough * 0.55);
  }

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 bounce = reflect(-view, normal);
    float grazing = pow(1.0 - max(dot(normal, view), 0.0), 5.0);

    float copper = clamp(max(vTint - 1.0, smoothstep(0.1, 0.45, vHeat)), 0.0, 1.0);
    float sapphire = clamp(vTint, 0.0, 1.0) * (1.0 - copper);
    float porcelain = 1.0 - copper - sapphire;

    // Sapphire: ink in the depth of the blade, clear blue toward the lit
    // edge. Its tone drifts a little from piece to piece.
    vec3 blue = toLinear(uPrimary);
    vec3 ink = blue * vec3(0.1, 0.14, 0.3);
    vec3 ice = mix(blue, vec3(0.12, 0.62, 1.0), 0.5);
    float depth = mix(0.62, smoothstep(0.0, 1.0, vRise), vBlade);
    vec3 gem = mix(ink, blue, smoothstep(0.0, 0.7, depth));
    gem = mix(gem, ice, smoothstep(0.72, 1.0, depth) * mix(0.25, 0.6, vTone) * vBlade);

    vec3 metal = mix(toLinear(uAccent), vec3(1.0, 0.7, 0.45), 0.3);
    vec3 paper = toLinear(uPaper);

    float shadow = mix(lit(vLight, 0.0045), 1.0, vFade);
    float key = max(dot(normal, uLightDirection), 0.0) * shadow;
    // Blades crowd each other at the foot, where little light arrives.
    float open = mix(1.0, mix(0.42, 1.0, vRise), vBlade);
    vec3 ambient = mix(uFloor, uSky, normal.y * 0.5 + 0.5) * open;

    vec3 diffuse = paper * porcelain + gem * sapphire + metal * copper * 0.28;
    vec3 color = diffuse * (ambient * 0.72 + key * uKey);

    float rough = porcelain * 0.55 + sapphire * 0.05 + copper * 0.24;
    vec3 mirror = vec3(0.035) * porcelain + vec3(0.03) * sapphire + metal * copper * 0.95;
    mirror += (1.0 - mirror) * grazing * (porcelain * 0.2 + sapphire * 0.4 + copper * 0.5);
    float seen = open * mix(0.5, 1.0, shadow);
    // Metal is only as good as the darks it reflects.
    float contrast = mix(1.0, smoothstep(-0.5, 0.75, bounce.y) * 0.95 + 0.12, copper);
    color += studio(bounce, rough) * mirror * seen * contrast;

    // Light carried through the stone comes out at its thin edges.
    color += ice * sapphire * pow(1.0 - abs(dot(normal, view)), 3.0) * 0.1 * open;

    // The key itself, tight on stone and broad on metal.
    vec3 halfway = normalize(uLightDirection + view);
    float gloss = mix(48.0, 110.0, sapphire);
    color += pow(max(dot(normal, halfway), 0.0), gloss) * shadow
      * (porcelain * 0.05 + sapphire * 0.5 + metal * copper * 0.8) * uStudio;

    // Roll highlights off by scaling, so a bright blue stays blue; only
    // light well past white bleaches.
    float peak = max(color.r, max(color.g, color.b));
    float rolled = peak < 0.75 ? peak : 0.75 + 0.25 * (1.0 - exp((0.75 - peak) / 0.25));
    color *= rolled / max(peak, 0.0001);
    color = mix(color, vec3(1.0), smoothstep(1.3, 3.0, peak) * 0.8);
    color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mix(color, uBackground, vFade), 1.0);
  }
`;

/** The turned disc under the rings: one mesh, same materials. */
export const plinthVertexShader = /* glsl */ `
  uniform mat4 uLightMatrix;
  uniform float uRadius;

  // Centroid: thin bevels must not read a normal from outside themselves.
  centroid varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vLight;
  varying float vTint;
  varying float vHeat;
  varying float vTone;
  varying float vBlade;
  varying float vRise;
  varying float vFade;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vWorld = world.xyz;
    vLight = (uLightMatrix * vec4(world.xyz + vNormal * uRadius * 0.008, 1.0)).xyz * 0.5 + 0.5;
    vTint = vHeat = vBlade = vFade = 0.0;
    vTone = 0.5;
    vRise = 1.0;
#ifdef SHADOW_PASS
    gl_Position = uLightMatrix * world;
#else
    gl_Position = projectionMatrix * viewMatrix * world;
#endif
  }
`;

/** Depth only; the shadow target's depth texture is what gets read. */
export const shadowFragmentShader = /* glsl */ `
  void main() { gl_FragColor = vec4(1.0); }
`;

/** The surface the plinth stands on: invisible except for its shadow. */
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
    // A cast shadow, plus the contact darkening right under the plinth.
    float thrown = 1.0 - lit(vLight, 0.035);
    float past = max(length(vPlane) - 1.0, 0.0);
    float contact = exp(-past * past * 90.0) * 0.6;
    float fade = 1.0 - smoothstep(1.1, 1.6, length(vPlane));
    gl_FragColor = vec4(uGroundColor, max(thrown, contact) * fade * uGroundAlpha);
  }
`;
