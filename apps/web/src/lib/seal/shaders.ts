import { CUBE_COUNT } from "./layouts";

/** How far apart the layers of the exploded view sit, in seal radii. */
const LAYER_LIFT = "0.17";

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
  uniform float uExplode;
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
  // Where the fragment is inside its own box, to trace light through it.
  varying vec3 vLocal;
  flat varying vec3 vHalf;
  flat varying mat3 vTurn;

  const float PI = 3.14159265;
  const int COLUMNS = 128;

  // Exploded view: which layer of the seal a radius belongs to. Mirrors
  // the layers of the parts in turned.ts.
  float layerAt(float radius) {
    if (radius > 0.8) return 0.0;
    return radius < 0.23 ? 5.0 : 4.0 - floor((radius - 0.23) / 0.14);
  }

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
        // A one stands up, a zero stays a low key. A slow swell runs
        // through the crown, kept low enough to leave the stone in view.
        float crown = mix(0.2, 0.17, (first.x - 0.3) / 0.42);
        float swell = sin(second.w * 3.0 + first.x * 9.0 + uTime * 0.7) * 0.04;
        float height = mix(0.03, crown + swell, bit.r * uIntro);
        p.size.y = height;
        p.size.x *= mix(0.5, 1.0, bit.r);
        y = -0.16 + height * 0.5;
        p.tint = bit.r;
        p.heat = bit.g;
        p.blade = 1.0;
      }
      y += layerAt(first.x) * uExplode * ${LAYER_LIFT};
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

    // Shapes change in a sweep from left to right, except the signature,
    // which is written: its cubes land in stroke order.
    float across = clamp(0.5 + 0.42 * (b.center.x - uToMatrix[3].x) / uRadius, 0.0, 1.0);
    float order = uTo == 2 ? aSeed.y : mix(across, aSeed.x, 0.2);
    if (uTo == 5) order = aSeed.x;
    float t = smoothstep(0.0, 1.0, clamp(uMix * 1.45 - order * 0.45, 0.0, 1.0));
    float flight = sin(t * PI);

    vec3 center = mix(a.center, b.center, t);
    vec3 size = mix(a.size, b.size, t);
    // Pages fold away early and unfold late, so no panel flies across.
    vec3 widest = max(a.size, b.size) / uRadius;
    float page = smoothstep(0.3, 0.8, max(widest.x, widest.y));
    size *= mix(1.0, pow(1.0 - flight, 3.0), page);

    // On the way every cube becomes one dash of a twisted cable, a ring of
    // six strands that turns in front of the page. Dust just drifts.
    float cable = uTo == 5 ? 0.0 : smoothstep(0.02, 0.3, t) * (1.0 - smoothstep(0.7, 0.98, t));
    // Evenly spaced, so the dashes join into lines; shuffled, so each
    // shape feeds the whole ring at once.
    int slot = (gl_InstanceID * 1237) % ${CUBE_COUNT};
    float along = (float(slot / 6) / ${CUBE_COUNT / 6}.0 + uTime * 0.02 + uMix * 0.35) * PI * 2.0;
    float strand = float(slot % 6) / 6.0 * PI * 2.0;
    float twist = strand + along * 7.0;
    float girth = 0.13 + 0.05 * sin(along * 3.0 + uTime);
    mat3 lean = aroundZ(-0.32) * aroundX(-1.05);
    vec3 outward = vec3(cos(along), sin(along), 0.0);
    vec3 forward = vec3(-sin(along), cos(along), 0.0);
    vec3 loop = outward * (0.84 + girth * cos(twist)) + vec3(0.0, 0.0, girth * sin(twist));
    vec3 heading = normalize(forward * (0.84 + girth * cos(twist))
      + (vec3(0.0, 0.0, cos(twist)) - outward * sin(twist)) * girth * 7.0);
    center = mix(center, uToMatrix[3].xyz + lean * loop * uRadius, cable);
    size = mix(size, vec3(0.026, 0.0095, 0.0095) * uRadius, cable);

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
    heading = lean * heading;
    e0 = normalize(mix(e0, heading * (dot(e0, heading) < 0.0 ? -1.0 : 1.0), cable));
    vec3 e1 = mix(a.basis[1], b.basis[1], t);
    e1 = normalize(e1 - e0 * dot(e0, e1));
    float loose = mix(uFrom == 5 ? 1.0 : 0.0, uTo == 5 ? 1.0 : 0.0, t) * (1.0 - cable);
    loose *= 1.0 - min(abs(uVelocity) * 3.0, 1.0);
    mat3 turn = mat3(e0, e1, cross(e0, e1)) * aroundY(aSeed.y * 30.0 * loose) * aroundX(aSeed.x * 40.0 * loose);

    // Constant-radius bevel: inset the corner, then push out by the normal.
    float bevel = min(size.x, min(size.y, size.z)) * 0.3;
    vLocal = aCorner * (size * 0.5 - bevel) + normal * bevel;
    vHalf = size * 0.5;
    vTurn = turn;
    vec3 world = center + turn * vLocal;

    vNormal = turn * normal;
    vWorld = world;
    vLight = (uLightMatrix * vec4(world + vNormal * uRadius * 0.008, 1.0)).xyz * 0.5 + 0.5;
    // Swap materials at the midpoint; blending blue into copper is mud.
    vTint = mix(a.tint, b.tint, smoothstep(0.44, 0.56, t));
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
  uniform float uSweep;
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
  // Where the fragment is inside its own box, to trace light through it.
  varying vec3 vLocal;
  flat varying vec3 vHalf;
  flat varying mat3 vTurn;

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
  // The lights follow the cursor, so highlights glide over the stone.
  vec3 studio(vec3 dir, float rough) {
    float c = cos(uSweep), s = sin(uSweep);
    dir.xz = mat2(c, s, -s, c) * dir.xz;
    float up = dir.y * 0.5 + 0.5;
    vec3 room = mix(uFloor, uSky, smoothstep(0.15, 0.95, up));
    room *= 1.0 - 0.45 * exp(-pow((dir.y + 0.08) / (0.16 + rough), 2.0)) * (1.0 - rough);
    float blur = 0.06 + rough * 0.6;
    float boxes = softbox(dir, normalize(vec3(-0.45, 0.8, 0.4)), normalize(vec3(0.87, 0.49, 0.0)), vec2(0.55, 0.3), blur)
      + 0.7 * softbox(dir, normalize(vec3(0.85, 0.25, 0.45)), normalize(vec3(-0.47, 0.0, 0.88)), vec2(0.12, 0.9), blur);
    return room + boxes * uStudio * (1.0 - rough * 0.55);
  }

  // What is seen through a block of sapphire: bend the ray in, let it
  // bounce inside the box while the angle is too shallow to leave, and
  // color it by the distance it traveled.
  vec3 throughStone(vec3 normal, vec3 view, vec3 absorb) {
    vec3 p = clamp(vLocal, -vHalf * 0.999, vHalf * 0.999);
    vec3 dir = refract(-view, normal, 1.0 / 1.6) * vTurn + 0.00001;
    float path = 0.0;
    vec3 leaving = dir;
    for (int i = 0; i < 4; i++) {
      vec3 reach = (sign(dir) * vHalf - p) / dir;
      float near = min(reach.x, min(reach.y, reach.z));
      p += dir * near;
      path += near;
      vec3 face = -sign(dir) * vec3(lessThanEqual(reach, vec3(near)));
      leaving = refract(dir, normalize(face), 1.6);
      if (dot(leaving, leaving) > 0.0) break;
      dir = reflect(dir, normalize(face));
      leaving = dir;
    }
    float unit = min(vHalf.x, min(vHalf.y, vHalf.z)) * 2.0;
    // A ray that ends high meets the lights, one that ends low the dark
    // foot between the blades.
    float height = p.y / vHalf.y * 0.5 + 0.5;
    vec3 seen = studio(normalize(vTurn * leaving), 0.06) * mix(0.3, 1.45, height * height);
    return seen * exp(-absorb * (path / unit) * 0.72);
  }

  void main() {
    vec3 normal = normalize(vNormal);
    float satin = 0.0;
#ifdef TURNED
    // Engine turning: line work cut into the porcelain, faded out where
    // it would be finer than a pixel. All in the seal's own plane.
    vec2 q = vLocal.xz;
    float radius = max(length(q), 0.001);
    float angle = atan(q.x, q.y);
    float pixel = length(fwidth(q));
    vec3 radial = vTurn * vec3(q.x, 0.0, q.y) / radius;
    vec3 around = vTurn * vec3(q.y, 0.0, -q.x) / radius;
    float top = smoothstep(0.8, 0.95, dot(normal, vTurn[1]));
    float glazed = 1.0 - min(vTint, 1.0);
    // Waving rays under the blades, a plain sunburst on the outer track.
    bool track = radius > 0.8;
    float rays = track ? 240.0 : 72.0;
    float wave = angle * rays + (track ? 0.0 : 3.4 * sin(radius * 101.0));
    float keep = 1.0 - smoothstep(0.35, 1.3, pixel * rays / radius);
    normal += around * cos(wave) * (track ? 0.12 : 0.22) * keep * top * glazed;
    normal = normalize(normal);
    satin = top * step(vTint, 0.5) * 0.35 + step(1.5, vTint);
#endif
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 bounce = reflect(-view, normal);
    float grazing = pow(1.0 - max(dot(normal, view), 0.0), 5.0);

    float copper = clamp(max(vTint - 1.0, smoothstep(0.2, 0.34, vHeat)), 0.0, 1.0);
    float sapphire = clamp(vTint, 0.0, 1.0) * (1.0 - copper);
    float porcelain = 1.0 - copper - sapphire;

    // Sapphire: ink in the depth of the blade, clear blue toward the lit
    // edge. Its tone drifts a little from piece to piece.
    vec3 blue = toLinear(uPrimary);
    vec3 absorption = -log(clamp(blue, vec3(0.02), vec3(0.93)));
    vec3 ink = blue * vec3(0.1, 0.14, 0.3);
    vec3 ice = mix(blue, vec3(0.12, 0.62, 1.0), 0.5);
    float depth = mix(0.62, smoothstep(0.0, 1.0, vRise), vBlade);
    vec3 gem = mix(ink, blue, smoothstep(0.0, 0.7, depth));
    gem = mix(gem, ice, smoothstep(0.72, 1.0, depth) * mix(0.25, 0.6, vTone) * vBlade);

#ifdef TURNED
    // The cabochon: a lens, so its far side shows upside down.
    vec3 bent = refract(-view, normal, 1.0 / 1.6);
    vec3 inside = studio(normalize(vec3(-bent.x, abs(bent.y), -bent.z)), 0.2);
    float clear = sapphire;
    vec3 stone = inside * exp(-absorption * 1.1) + ice * pow(max(dot(normal, -uLightDirection) * 0.5 + 0.5, 0.0), 2.0) * 0.5;
#else
    // Hairlines stay solid ink; only pieces with some body are clear.
    float slim = min(vHalf.x, min(vHalf.y, vHalf.z)) * 2.0 / uRadius;
    float clear = sapphire * smoothstep(0.016, 0.026, slim);
    vec3 stone = clear > 0.0 ? throughStone(normal, view, absorption) : vec3(0.0);
#endif

    vec3 metal = mix(toLinear(uAccent), vec3(1.0, 0.7, 0.45), 0.3);
    vec3 paper = toLinear(uPaper);

    float shadow = mix(lit(vLight, 0.0045), 1.0, vFade);
    float key = max(dot(normal, uLightDirection), 0.0) * shadow;
    // Blades crowd each other at the foot, where little light arrives.
    float open = mix(1.0, mix(0.42, 1.0, vRise), vBlade);
    vec3 ambient = mix(uFloor, uSky, normal.y * 0.5 + 0.5) * open;

    vec3 diffuse = paper * porcelain + gem * (sapphire - clear * 0.6) + metal * copper * 0.28;
    vec3 color = diffuse * (ambient * 0.72 + key * uKey);

    color += stone * clear * mix(0.6, 1.25, open);
#ifndef TURNED
    // Cut glass is lit through its edges: light gathered by the faces
    // leaves at the bevels and along the top.
    vec3 facing = abs(normal * vTurn);
    float bevel = smoothstep(0.03, 0.2, 1.0 - max(facing.x, max(facing.y, facing.z)));
    float crest = smoothstep(0.6, 0.95, (normal * vTurn).y) * vBlade;
    color += ice * clear * (bevel * mix(0.12, 0.55, vRise) + crest * mix(0.35, 0.6, vTone)) * mix(0.45, 1.0, shadow);
#endif

    float rough = porcelain * 0.55 + sapphire * 0.05 + copper * 0.17;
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

#ifdef TURNED
    // Turned surfaces catch light as two bright wedges, not as a spot.
    float skew = dot(around, halfway);
    color += pow(max(1.0 - skew * skew, 0.0), 90.0) * satin * max(dot(normal, uLightDirection), 0.0) * shadow
      * mix(paper * 0.35, metal * 0.9, copper) * uStudio;
#endif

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

/** The lathe parts: one mesh, same materials. See turned.ts. */
export const turnedVertexShader = /* glsl */ `
  uniform mat4 uLightMatrix;
  attribute vec3 aPart;
  uniform float uRadius;
  uniform float uSpin;
  uniform float uExplode;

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
  // Where the fragment is inside its own box, to trace light through it.
  varying vec3 vLocal;
  flat varying vec3 vHalf;
  flat varying mat3 vTurn;

  void main() {
    float a = uSpin * aPart.z;
    mat3 spin = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a));
    vec3 lifted = spin * position + vec3(0.0, aPart.y * uExplode * ${LAYER_LIFT}, 0.0);
    vec4 world = modelMatrix * vec4(lifted, 1.0);
    vTurn = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz)) * spin;
    vNormal = normalize(vTurn * normal);
    vLocal = position;
    vHalf = vec3(1.0);
    vWorld = world.xyz;
    vLight = (uLightMatrix * vec4(world.xyz + vNormal * uRadius * 0.008, 1.0)).xyz * 0.5 + 0.5;
    vTint = aPart.x;
    vHeat = vBlade = vFade = 0.0;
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
  uniform float uOpen;
  varying vec3 vLight;
  varying vec2 vPlane;
  ${shadowLookup}
  void main() {
    // A cast shadow, plus the contact darkening right under the plinth.
    float thrown = 1.0 - lit(vLight, 0.035);
    float past = max(length(vPlane) - 1.0, 0.0);
    float contact = exp(-past * past * 90.0) * 0.6 * uOpen * uOpen;
    float fade = 1.0 - smoothstep(1.1, 1.6, length(vPlane));
    gl_FragColor = vec4(uGroundColor, max(thrown, contact) * fade * uGroundAlpha);
  }
`;
