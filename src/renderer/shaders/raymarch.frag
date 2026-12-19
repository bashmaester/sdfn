#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 uResolution;
uniform vec2 uViewportOrigin;
uniform mat4 uInverseProjection;
uniform mat4 uCameraWorld;
uniform mat4 uProjectionMatrix;
uniform mat4 uViewMatrix;
uniform vec3 uCameraPos;
uniform float uFovTan;
uniform float uOrtho;
uniform vec4 uSliceAnchor;
uniform mat4 uSliceFrame; // columns: basisX, basisY, basisZ, normal
uniform vec4 uBoundsMin;
uniform vec4 uBoundsMax;
uniform float uMaxSteps;
uniform float uShadowSteps;
uniform float uAoSamples;
uniform float uStepSafety;
uniform float uEpsilon;
uniform float uDebugMode;
uniform float uGhostEnabled;
uniform float uGhostDelta;
uniform float uWireframe;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform float uLightIntensity;
uniform vec3 uBackground;
uniform float uTime;

uniform vec4 uNodePos[64];
uniform mat4 uNodeRotInv[64];
uniform vec4 uNodePivot[64];
uniform float uNodeMinScale[64];
uniform vec4 uPrimA[64];
uniform vec4 uPrimB[64];
uniform vec4 uPrimC[64];
uniform vec3 uMatColor[32];
uniform float uMatRough[32];
uniform float uMatMetal[32];
uniform vec3 uMatEmission[32];
uniform float uMatEmissionStrength[32];
uniform float uMatTexKind[32];
uniform float uMatTexFreq[32];

// __SCENE_FIELD__
// __SCENE_MATERIAL__

vec4 embedSlice(vec3 p) { return uSliceAnchor + uSliceFrame * vec4(p, 0.0); }
vec4 sliceDir(vec3 d) { return uSliceFrame * vec4(d, 0.0); }

vec3 getRayDirection(vec2 ndc) {
  vec4 point = uInverseProjection * vec4(ndc, 1.0, 1.0);
  vec3 viewDir = normalize(point.xyz / point.w);
  return normalize(mat3(uCameraWorld) * viewDir);
}

struct MarchResult { bool hit; float t; vec4 pos; int steps; float field; };

MarchResult march4(vec4 ro, vec4 rd, float nearT, float farT, float maxSteps) {
  MarchResult r; r.hit = false; r.t = farT; r.steps = 0; r.field = 1e9; r.pos = ro;
  float t = nearT;
  for (int i = 0; i < 512; i++) {
    if (float(i) >= maxSteps) break;
    vec4 p = ro + rd * t;
    float d = sceneField(p);
    r.steps = i; r.field = d;
    float eps = uEpsilon * (1.0 + t * 0.05);
    if (abs(d) < eps) {
      // Candidate: verify sign change along ray (slice intersection check).
      float d2 = sceneField(p + rd * eps * 4.0);
      if (d * d2 <= 0.0 || (abs(d) < eps * 0.25 && abs(d2 - d) > eps * 0.01)) {
        r.hit = true; r.t = t; r.pos = p; return r;
      }
    }
    float step = abs(d) * uStepSafety;
    if (step < 1e-5) step = 1e-5;
    t += step;
    if (t > farT) break;
    // Bounds clip: if ray is far outside bounds and moving away, early out.
    if (t > nearT + 200.0) break;
  }
  r.t = t;
  return r;
}

vec3 calcSliceNormal(vec4 p, float eps) {
  vec4 ex = uSliceFrame[0] * eps;
  vec4 ey = uSliceFrame[1] * eps;
  vec4 ez = uSliceFrame[2] * eps;
  vec3 g = vec3(
    sceneField(p + ex) - sceneField(p - ex),
    sceneField(p + ey) - sceneField(p - ey),
    sceneField(p + ez) - sceneField(p - ez));
  float l = length(g);
  if (l < 1e-8) return vec3(0.0, 1.0, 0.0);
  return g / l;
}

vec4 calcNormal4(vec4 p, float eps) {
  vec4 e = vec4(eps, 0.0, 0.0, 0.0);
  vec4 g = vec4(
    sceneField(p + e) - sceneField(p - e),
    sceneField(p + e.yxwz) - sceneField(p - e.yxwz),
    sceneField(p + e.zwxy) - sceneField(p - e.zwxy),
    sceneField(p + e.yzwx) - sceneField(p - e.yzwx));
  float l = length(g);
  if (l < 1e-8) return vec4(0.0, 1.0, 0.0, 0.0);
  return g / l;
}

float calcAO(vec4 p, vec3 n3) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uAoSamples) break;
    float h = 0.05 + 0.25 * float(i) / max(uAoSamples, 1.0);
    vec4 sp = p + (uSliceFrame * vec4(n3 * h, 0.0));
    float d = sceneField(sp);
    occ += (h - d) * sca;
    sca *= 0.75;
  }
  return clamp(1.0 - 1.2 * occ, 0.0, 1.0);
}

float calcShadow(vec4 p, vec3 lightDir3) {
  vec4 rd = sliceDir(lightDir3);
  float t = 0.02;
  float res = 1.0;
  for (int i = 0; i < 96; i++) {
    if (float(i) >= uShadowSteps) break;
    float d = sceneField(p + rd * t);
    if (d < 0.001) return 0.0;
    res = min(res, 8.0 * d / t);
    t += clamp(d, 0.02, 0.5);
    if (t > 20.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

vec3 applyTexture(vec3 base, vec4 p4, int mid) {
  float kind = uMatTexKind[mid];
  float freq = uMatTexFreq[mid];
  if (kind < 0.5) return base;
  if (kind < 1.5) {
    vec4 cells = floor(p4 * freq);
    float c = mod(cells.x + cells.y + cells.z + cells.w, 2.0);
    return base * (0.75 + 0.5 * c);
  } else if (kind < 2.5) {
    vec4 g = abs(fract(p4 * freq) - 0.5);
    float line = smoothstep(0.45, 0.5, max(max(g.x, g.y), max(g.z, g.w)));
    return base * (1.0 - 0.4 * line);
  } else {
    float band = 0.5 + 0.5 * sin(p4.w * freq * 3.14159);
    return base * (0.8 + 0.4 * band);
  }
}

// The SDF has no triangle edges. Draw a procedural slice-space grid on each
// encountered surface; empty cells let the ray continue to the next surface.
float gridLine(vec2 uv, float width) {
  vec2 distanceToLine = abs(fract(uv - 0.5) - 0.5);
  vec2 lines = 1.0 - smoothstep(vec2(width * 0.5), vec2(width * 1.5), distanceToLine);
  return max(lines.x, lines.y);
}

float surfaceGrid(vec3 point, vec3 normal, float t) {
  vec3 weights = pow(abs(normal), vec3(4.0));
  weights /= max(weights.x + weights.y + weights.z, 0.0001);
  // Estimate one pixel in slice coordinates without derivatives inside the
  // divergent multi-hit march. Grid spacing is 0.25 slice units.
  float distanceScale = uOrtho > 0.5 ? 1.0 : max(t, 0.01);
  float width = clamp(8.0 * distanceScale / (uResolution.y * abs(uProjectionMatrix[1][1])), 0.001, 0.25);
  vec3 p = point * 4.0;
  return weights.x * gridLine(p.yz, width) + weights.y * gridLine(p.xz, width) + weights.z * gridLine(p.xy, width);
}

void main() {
  vec2 ndc = ((gl_FragCoord.xy - uViewportOrigin) / uResolution) * 2.0 - 1.0;
  vec3 ro3, rd3;
  if (uOrtho > 0.5) {
    rd3 = normalize(mat3(uCameraWorld) * vec3(0.0, 0.0, -1.0));
    vec4 nearP = uInverseProjection * vec4(ndc, -1.0, 1.0);
    vec4 farP = uInverseProjection * vec4(ndc, 1.0, 1.0);
    vec3 nearW = (uCameraWorld * vec4(nearP.xyz / nearP.w, 1.0)).xyz;
    vec3 farW = (uCameraWorld * vec4(farP.xyz / farP.w, 1.0)).xyz;
    ro3 = nearW; rd3 = normalize(farW - nearW);
  } else {
    ro3 = uCameraPos;
    rd3 = getRayDirection(ndc);
  }
  vec4 ro = embedSlice(ro3);
  vec4 rd = sliceDir(rd3);

  MarchResult m = march4(ro, rd, 0.01, 60.0, uMaxSteps);

  float wireCoverage = 0.0;
  if (uWireframe > 0.5) {
    // Continue through grid openings so back-facing and overlapping surfaces
    // remain visible. The bounded number of crossings keeps this interactive.
    bool wireHit = false;
    for (int layer = 0; layer < 8; layer++) {
      if (!m.hit) break;
      float eps = 0.002 * (1.0 + m.t * 0.1);
      vec3 normal = calcSliceNormal(m.pos, eps);
      wireCoverage = surfaceGrid(ro3 + rd3 * m.t, normal, m.t);
      if (wireCoverage > 0.05) { wireHit = true; break; }
      float nextT = m.t + max(0.01, uEpsilon * (1.0 + m.t * 0.05) * 8.0);
      m = march4(ro, rd, nextT, 60.0, uMaxSteps);
    }
    m.hit = wireHit;
  }

  // Ghost slices (neighboring cross-sections).
  vec3 ghostColor = vec3(0.0);
  float ghostAlpha = 0.0;
  if (uGhostEnabled > 0.5) {
    vec4 nrm = uSliceFrame[3];
    for (int gi = 0; gi < 2; gi++) {
      float sgn = gi == 0 ? -1.0 : 1.0;
      vec4 gro = ro + nrm * (sgn * uGhostDelta);
      MarchResult g = march4(gro, rd, 0.01, 60.0, 48.0);
      if (g.hit && (!m.hit || g.t < m.t)) {
        ghostColor = gi == 0 ? vec3(0.2, 0.8, 0.9) : vec3(0.9, 0.3, 0.8);
        ghostAlpha = 0.35;
      }
    }
  }

  if (!m.hit) {
    vec3 bg = uBackground;
    // Subtle vignette background.
    bg *= 0.8 + 0.2 * (1.0 - length(ndc) * 0.5);
    fragColor = vec4(mix(bg, ghostColor, ghostAlpha), 1.0);
    // Write far depth.
    gl_FragDepth = 1.0;
    return;
  }

  vec4 p4 = m.pos;
  vec3 hit3 = ro3 + rd3 * m.t;
  float eps = 0.002 * (1.0 + m.t * 0.1);
  vec3 n3 = calcSliceNormal(p4, eps);
  vec4 n4 = calcNormal4(p4, eps);
  int mid = sceneMaterial(p4);
  vec3 base = uMatColor[mid];
  base = applyTexture(base, p4, mid);
  float rough = uMatRough[mid];
  float metal = uMatMetal[mid];

  vec3 lightDir3 = normalize(uLightPos - hit3);
  float diff = max(dot(n3, lightDir3), 0.0);
  float shadow = calcShadow(p4, lightDir3);
  float ao = calcAO(p4, n3);
  vec3 halfV = normalize(lightDir3 - rd3);
  float spec = pow(max(dot(n3, halfV), 0.0), mix(64.0, 8.0, rough));
  vec3 col = base * (0.15 + 0.85 * diff * shadow * ao) * uLightColor * uLightIntensity;
  col += uLightColor * spec * (1.0 - metal) * shadow * 0.6;
  col += uMatEmission[mid] * uMatEmissionStrength[mid];
  // W-facing tint: surfaces whose 4D normal points out of slice get violet tint.
  float wFacing = abs(dot(n4, uSliceFrame[3]));
  col = mix(col, col * vec3(0.7, 0.6, 1.2) + vec3(0.1, 0.05, 0.2), wFacing * 0.35);

  if (uDebugMode > 0.5 && uDebugMode < 1.5) {
    col = n3 * 0.5 + 0.5;
  } else if (uDebugMode >= 1.5 && uDebugMode < 2.5) {
    col = vec3(float(m.steps) / uMaxSteps);
  } else if (uDebugMode >= 2.5 && uDebugMode < 3.5) {
    col = vec3(wFacing);
  } else if (uDebugMode >= 3.5 && uDebugMode < 4.5) {
    col = vec3(clamp(m.field * 2.0 + 0.5, 0.0, 1.0));
  } else if (uDebugMode >= 4.5 && uDebugMode < 5.5) {
    col = vec3(float(mid) / 8.0, fract(float(mid) * 0.37), fract(float(mid) * 0.61));
  } else if (uDebugMode >= 5.5) {
    col = vec3(clamp(p4.w * 0.25 + 0.5, 0.0, 1.0), clamp(p4.x * 0.25 + 0.5, 0.0, 1.0), clamp(p4.y * 0.25 + 0.5, 0.0, 1.0));
  }

  if (uWireframe > 0.5) {
    vec3 wireColor = vec3(0.72, 0.66, 1.0);
    col = mix(uBackground, wireColor, clamp(wireCoverage, 0.0, 1.0));
  }
  col = mix(col, ghostColor, ghostAlpha * 0.5);
  fragColor = vec4(col, 1.0);

  vec4 clip = uProjectionMatrix * uViewMatrix * vec4(hit3, 1.0);
  float ndcDepth = clip.z / clip.w;
  gl_FragDepth = ndcDepth * 0.5 + 0.5;
}
