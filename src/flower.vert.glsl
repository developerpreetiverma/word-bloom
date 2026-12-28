// Every word is one instanced quad. It knows its spot on a petal, leaf or stem, and this shader works out where
// that spot is right now: drifting in the dark, flying in, packed into the bud, or out on an open petal.

attribute vec2 aUv;     // position on the blade: along, across
attribute vec4 aShape;  // ring (0 centre .. 1 outside) or depth on the stem, azimuth, length, half width
attribute vec3 aKind;   // 0 petal / 1 stem / 2 leaf, outline (1 runs along the blade, 2 across its tip), random per blade
attribute vec4 aRand;
attribute vec4 aGlyph;  // rectangle in the atlas
attribute vec3 aSize;   // width, height, and how much of the blade the word covers along its line

uniform float uTime;    // seconds into the story
uniform float uClock;   // free running, for idle sway
uniform float uSpread;  // how wide the words scatter, follows the screen shape

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

float petalWidth(float u) { return pow(u, 0.62) * (1.0 - 0.16 * pow(u, 4.0)); }
float petalReach(float v) { return 1.0 - 0.36 * pow(abs(v), 2.6); }
float leafWidth(float u) { return pow(max(0.0, sin(3.14159 * pow(u, 0.8))), 0.9); }
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }

vec3 stemCurve(float y) { return vec3(0.05 * sin(y * 1.5), y, 0.0); }

float petalOpen() {
  // Outer rings go first, the heart of the rose last.
  float begin = 9.2 + (1.0 - aShape.x) * 3.0 + aKind.z * 0.5;
  return ease((uTime - begin) / 3.6);
}

float leafOpen() { return ease((uTime - 8.4 - aKind.z * 0.8) / 1.8); }

vec3 petal(vec2 q, float open) {
  float t = aShape.x;
  // Veins fan out to a rounded lip: the sides of a petal are shorter than its middle.
  float u = clamp(q.x, 0.001, 1.0) * petalReach(q.y);

  // The petal's spine is an arc: a = lean at the base, b = how much it bends by the tip (radians from upright).
  float a = mix(mix(0.95, 1.38, t), mix(0.38, 1.72, pow(t, 0.85)), open);
  float b = mix(mix(-1.35, -1.98, t), mix(-1.05, 0.85, pow(t, 1.6)), open);
  b += open * (aKind.z - 0.5) * 0.35;
  if (abs(b) < 0.02) b = 0.02;
  float len = mix(mix(1.06, 1.17, t) + (aKind.z - 0.5) * 0.26, aShape.z, open);
  float th = a + b * u;
  float r = len * (cos(a) - cos(th)) / b;
  float y = len * (sin(th) - sin(a)) / b;
  r *= mix(0.84, 1.0, open);
  y *= mix(1.12, 1.0, open);

  // Across: wrapped round the bud when shut, a shallow cup when open.
  float halfW = mix(0.36, aShape.w, open);
  float s = q.y * halfW * petalWidth(u);
  float R = mix(max(r, 0.03), mix(0.32, 1.1, t), open);
  float ang = clamp(s / R, -2.4, 2.4);
  float side = R * sin(ang);
  float lift = R * (1.0 - cos(ang));
  lift *= mix(1.0, mix(1.0, 0.25, t), open);

  // Ruffled lip that rolls back a little.
  float lip = u * u * u;
  lift += open * lip * (0.035 * sin(q.y * 6.0 + aKind.z * 30.0) + 0.02 * sin(q.y * 13.0 + aKind.z * 70.0));
  lift -= open * 0.10 * t * pow(u, 6.0);

  r += -cos(th) * lift;
  y += sin(th) * lift;

  float c = cos(aShape.y), n = sin(aShape.y);
  return vec3(c * r - n * side, y, n * r + c * side);
}

vec3 leaf(vec2 q, float open) {
  float u = clamp(q.x, 0.0, 1.0);
  float a = mix(0.12, 1.15, open);
  float b = mix(-0.05, 0.55, open);
  float th = a + b * u;
  float r = aShape.z * (cos(a) - cos(th)) / b;
  float y = aShape.z * (sin(th) - sin(a)) / b;
  float s = q.y * aShape.w * leafWidth(u) * mix(0.3, 1.0, open);
  float fold = abs(s) * 0.35;
  r += -cos(th) * fold;
  y += sin(th) * fold;
  float c = cos(aShape.y), n = sin(aShape.y);
  return stemCurve(-aShape.x) + vec3(c * r - n * s, y, n * r + c * s);
}

vec3 stem(vec2 q) {
  float ang = q.y * 6.28318;
  return stemCurve(0.03 - q.x * aShape.z) + aShape.w * vec3(cos(ang), 0.0, sin(ang));
}

vec3 place(vec2 q, float open) {
  if (aKind.x < 0.5) return petal(q, open);
  if (aKind.x < 1.5) return stem(q);
  return leaf(q, open);
}

void main() {
  bool isPetal = aKind.x < 0.5;
  bool isStem = aKind.x > 0.5 && aKind.x < 1.5;
  float open = isPetal ? petalOpen() : (isStem ? 0.0 : leafOpen());

  // Where the word belongs, and which way the surface runs there.
  vec3 home = place(aUv, open);
  // Both ends of the word sit on the surface, so lines of words bend with the petal.
  bool acrossTip = aKind.y > 1.5;
  vec2 line = acrossTip ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
  vec2 other = acrossTip ? vec2(-0.03, 0.0) : vec2(0.0, aUv.y > 0.9 ? -0.03 : 0.03);
  vec3 reach = place(aUv + line * position.x * aSize.z, open) - home;
  vec3 along = normalize(reach * sign(position.x) + vec3(0.0, 1e-5, 0.0));
  vec3 across = (place(aUv + other, open) - home) * (acrossTip || aUv.y > 0.9 ? -1.0 : 1.0);
  across = normalize(across - along * dot(across, along) + vec3(1e-5, 0.0, 0.0));

  // The young flower starts as a tight knot and swells while words pour in.
  float grow = mix(0.22, 1.0, ease((uTime - 1.6) / 5.2));
  float swell = isPetal ? grow : mix(grow, 1.0, 0.5);
  home *= swell;
  reach *= swell;

  // Flight.
  float hero = step(0.9995, aRand.w);
  float order = isPetal ? aUv.x * 1.6 : (isStem ? 1.2 + aUv.x * 7.0 : 4.6 + aUv.x * 1.2);
  float start = 0.7 + order + aRand.x * (isPetal ? 4.8 : 1.8);
  start = mix(start, 0.9 + aRand.x * 0.9, hero);
  float travel = 1.1 + aRand.y * 1.1;
  float fly = clamp((uTime - start) / travel, 0.0, 1.0);
  float arrive = 1.0 - pow(1.0 - fly, 3.0);
  arrive = mix(arrive, ease(fly), 0.5);

  float az = fract(aRand.y * 7.31) * 6.28318;
  float dist = 0.25 + 1.6 * pow(aRand.z, 2.2);
  vec3 origin = vec3(cos(az) * dist * 1.1 * uSpread, 0.42 + sin(az) * dist * 0.66, (aRand.x - 0.5) * 1.6);
  if (!isPetal) origin.y -= 0.9;
  if (hero > 0.5) origin = vec3(cos(az) * 1.0 * uSpread, 0.45 + sin(az) * 0.7, 0.5 + aRand.z * 0.6);
  origin += 0.05 * vec3(sin(uClock * 0.7 + aRand.x * 40.0), cos(uClock * 0.6 + aRand.z * 40.0), 0.0);

  vec3 p = mix(origin, home, arrive);

  // Idle breathing, stronger the further out on a petal.
  float loose = isPetal ? open * aUv.x * aUv.x : 0.0;
  p.y += loose * 0.012 * sin(uClock * 1.1 + aShape.y * 2.0);
  p.x += (p.y + 1.0) * 0.012 * sin(uClock * 0.55) * arrive;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mat3 m = mat3(modelViewMatrix);
  vec3 ax = normalize(m * along);
  vec3 ay = normalize(m * across);
  // Never show a word in mirror writing.
  if (dot(cross(ax, ay), -mv.xyz) < 0.0) ay = -ay;
  vec3 normal = normalize(cross(ax, ay));

  // In the air words face the viewer and read left to right; they turn into the petal as they land.
  float turn = smoothstep(0.86, 1.0, arrive);
  vec3 fx = normalize(mix(vec3(1.0, 0.0, 0.0), ax, turn) + vec3(1e-4));
  vec3 fy = mix(vec3(0.0, 1.0, 0.0), ay, turn);
  fy = normalize(fy - fx * dot(fx, fy) + vec3(0.0, 1e-4, 0.0));

  float flying = mix(1.0 + aRand.z * 0.7, 4.5, hero);
  float scale = mix(flying, 1.0, arrive) * mix(1.0, max(grow, 0.55), arrive);
  vec3 dx = mix(fx * position.x * aSize.x * scale, m * reach, turn);
  mv.xyz += dx + fy * position.y * aSize.y * scale;
  gl_Position = projectionMatrix * mv;

  // Colour.
  vec3 ink;
  if (isPetal) {
    vec3 deep = mix(vec3(0.86, 0.20, 0.42), vec3(0.94, 0.46, 0.50), aKind.z);
    vec3 mid = mix(vec3(0.95, 0.44, 0.60), vec3(0.98, 0.64, 0.66), aKind.z);
    vec3 pale = mix(vec3(1.0, 0.68, 0.77), vec3(1.0, 0.82, 0.79), aKind.z);
    ink = mix(deep, mid, smoothstep(0.0, 0.5, aUv.x));
    ink = mix(ink, pale, smoothstep(0.45, 1.0, aUv.x));
  } else {
    ink = mix(vec3(0.10, 0.46, 0.27), vec3(0.32, 0.78, 0.50), aRand.z);
  }
  ink *= 0.82 + 0.36 * aRand.y;
  float lit = 0.62 + 0.4 * abs(normal.z);
  lit *= 0.80 + 0.32 * max(0.0, dot(normal, normalize(vec3(-0.4, 0.8, 0.5))));
  // Shadow gathers where petals overlap, and stays rosy instead of going grey.
  float depth = isPetal ? mix(1.0, smoothstep(0.0, 0.85, aUv.x), open * 0.75) : 1.0;
  lit *= depth;
  ink *= mix(isPetal ? vec3(0.42, 0.10, 0.20) : vec3(0.25, 0.45, 0.35), vec3(1.06), clamp(lit, 0.0, 1.0));
  if (aKind.y > 0.5) ink = mix(ink, isPetal ? vec3(1.0, 0.88, 0.89) : vec3(0.55, 0.95, 0.70), isPetal ? 0.3 + 0.55 * open : 0.6);

  float white = max(1.0 - smoothstep(2.6, 5.2, uTime - aUv.x * 0.6), (1.0 - arrive) * 0.75);
  vColor = mix(ink, vec3(1.0, 0.95, 0.96), white);

  vAlpha = smoothstep(start - 0.25, start + 0.15, uTime);
  vAlpha = mix(vAlpha, smoothstep(0.1 + aRand.x * 0.5, 0.8 + aRand.x * 0.5, uTime), hero);
  if (vAlpha <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  vUv = aGlyph.xy + uv * aGlyph.zw;
}
