uniform sampler2D uAtlas;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  // Tiny words average out to grey in the mipmaps; lift them so a petal keeps its body from far away.
  vec2 texels = fwidth(vUv) * 2048.0;
  float shrink = log2(max(1.0, max(texels.x, texels.y)));
  float a = texture2D(uAtlas, vUv).a * (1.0 + shrink * 0.55);
  a = min(a, 1.0) * vAlpha;
  if (a < 0.12) discard;
  gl_FragColor = vec4(vColor, a);
}
