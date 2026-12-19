// Shared 4D SDF primitives (GLSL ES 3.00). Params: A, B, C vec4 per primitive.
float sd_sphere4(vec4 q, vec4 A, vec4 B, vec4 C) { return length(q) - A.x; }
float sd_box4(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec4 qq = abs(q) - A;
  return length(max(qq, vec4(0.0))) + min(max(max(qq.x, qq.y), max(qq.z, qq.w)), 0.0);
}
float sd_roundedBox4(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec4 qq = abs(q) - (A - B.x);
  return length(max(qq, vec4(0.0))) + min(max(max(qq.x, qq.y), max(qq.z, qq.w)), 0.0) - B.x;
}
float sd_plane4(vec4 q, vec4 A, vec4 B, vec4 C) { return dot(q, normalize(A)) - B.x; }
float sd_capsule4(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec4 pa = q - A; vec4 ba = B - A; float l2 = dot(ba, ba);
  float hh = (l2 < 1e-12) ? 0.0 : clamp(dot(pa, ba) / l2, 0.0, 1.0);
  return length(pa - ba * hh) - C.x;
}
float sd_spherinder(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec2 d = vec2(length(q.xyz) - A.x, abs(q.w) - A.y);
  return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);
}
float sd_duocylinder(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec2 d = vec2(length(q.xy) - A.x, length(q.zw) - A.y);
  return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);
}
float sd_circleTube4(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec3 qq = vec3(length(q.xy) - A.x, q.z, q.w);
  return length(qq) - A.y;
}
float sd_cliffordTorusTube(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec2 qq = vec2(length(q.xy), length(q.zw)) - A.xy;
  return length(qq) - B.x;
}
float sd_cell16(vec4 q, vec4 A, vec4 B, vec4 C) { return (dot(abs(q), vec4(1.0)) - A.x) * 0.5; }
float sd_ellipsoid4(vec4 q, vec4 A, vec4 B, vec4 C) {
  vec4 qq = q / A;
  return (length(qq) - 1.0) * min(min(A.x, A.y), min(A.z, A.w));
}
float opSmoothUnion(float a, float b, float k) {
  if (k <= 0.0) return min(a, b);
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
