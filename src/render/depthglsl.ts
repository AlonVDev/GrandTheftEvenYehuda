// Shader part for every pass that reads the depth of the picture: how far away a point is, and where it stands.
export const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform vec4 lens; varying vec2 vUv;
// lens: tan of half the view width and height, near, far
float far(vec2 u){ float d = texture2D(tDepth,u).r; return lens.z*lens.w/(lens.w-d*(lens.w-lens.z)); }
// A depth is only true at the middle of its pixel: anywhere else a slanted wall gets false steps, seen as stripes.
vec3 place(vec2 u){ u = (floor(u*vec2(textureSize(tDepth,0)))+.5)/vec2(textureSize(tDepth,0)); float z = far(u); return vec3((u*2.-1.)*lens.xy*z,-z); }
`;
