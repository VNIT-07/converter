// WebGL 2 true-ASCII video converter & renderer (inspired by OCULUS 3.2 pipeline).
// Pass 1 (scene): fits, edge-sharpens & color-grades the live video frame (or animated demo).
// Pass 2 (blur):  separable Gaussian blur for character bloom glow.
// Pass 3 (ink):   maps luminance to a crisp mipmapped glyph atlas over OLED black,
//                 with optional full-resolution Original <-> ASCII split compare.
// Intersect a rotating faceted crystal or a striped globe in object space.
const studioSceneGLSL = `
uniform int sceneShape;
uniform float sceneAspect;
vec3 sceneColor(vec2 uv, float time) {
    vec2 screen = (uv - 0.5) * vec2(sceneAspect, 1.0);
    vec3 eye = vec3(0.0, 0.0, 3.5);
    vec3 ray = normalize(vec3(screen, -1.05));
    float yaw = time * 0.45, tilt = 0.38;
    mat2 spin = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw));
    mat2 lean = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt));
    eye.yz = lean * eye.yz;
    ray.yz = lean * ray.yz;
    eye.xz = spin * eye.xz;
    ray.xz = spin * ray.xz;
    vec3 light = normalize(vec3(-0.5, 0.8, 1.0));
    light.yz = lean * light.yz;
    light.xz = spin * light.xz;
    vec3 normal = vec3(0.0), color;
    if (sceneShape == 1) {
        float nearHit = 0.0, farHit = 20.0;
        for (int i = 0; i < 8; i++) {
            vec3 n = vec3((i & 1) == 0 ? -1.0 : 1.0,
                          (i & 2) == 0 ? -0.78 : 0.78,
                          (i & 4) == 0 ? -1.0 : 1.0);
            float slope = dot(n, ray), distanceToFace = 0.93 - dot(n, eye);
            if (abs(slope) < 0.00001) {
                if (distanceToFace < 0.0) return vec3(0.0);
                continue;
            }
            float t = distanceToFace / slope;
            if (slope > 0.0) farHit = min(farHit, t);
            else if (t > nearHit) { nearHit = t; normal = normalize(n); }
        }
        if (farHit < nearHit) return vec3(0.0);
        vec3 hit = eye + nearHit * ray;
        color = mix(vec3(0.36, 0.44, 0.98), vec3(0.55, 1.0, 0.76), clamp(hit.y + 0.55, 0.0, 1.0));
    } else {
        float b = dot(eye, ray);
        float disc = b * b - dot(eye, eye) + 1.0;
        if (disc < 0.0) return vec3(0.0);
        normal = normalize(eye + (-b - sqrt(disc)) * ray);
        float bands = sin(normal.y * 19.0 + 1.1 * sin(atan(normal.z, normal.x) * 3.0));
        color = mix(vec3(0.22, 0.31, 0.70), vec3(1.0, 0.62, 0.32), smoothstep(-0.65, 0.65, bands));
    }
    return color * (0.27 + 0.73 * max(dot(normal, light), 0.0));
}
`;

window.ASCII_SHADERS = {
vertex: `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,

scene: `#version 300 es
precision highp float;
uniform sampler2D videoTex;
uniform vec2 resolution;
uniform vec2 videoSize;
uniform int fitMode;      // 0 = cover, 1 = contain, 2 = stretch
uniform float flipX;
uniform float useDemo;
${studioSceneGLSL}
uniform float clock;
uniform float sharpness;
uniform float contrast;
uniform float gammaVal;
uniform float saturation;
uniform float invertLum;
uniform float vignette;
out vec4 frag;

vec3 palette(float t) {
    return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.00, 0.28, 0.58)));
}

vec3 demoFrame(vec2 uv) {
    vec2 p = (uv - 0.5) * vec2(resolution.x / max(1.0, resolution.y), 1.0);
    float r = length(p);
    float a = atan(p.y, p.x);

    float swirl = sin(r * 13.0 - clock * 1.9 + sin(a * 3.0 + clock * 0.7) * 1.4);
    float rays = 0.5 + 0.5 * cos(a * 6.0 - clock * 0.8 + r * 4.5);
    float ring = exp(-pow((r - 0.30 - 0.04 * sin(clock * 1.3)) / 0.11, 2.0));
    float inner = exp(-pow((r - 0.13) / 0.05, 2.0));
    float pupil = smoothstep(0.075, 0.115, r);

    vec3 col = palette(r * 0.65 - clock * 0.10 + 0.18 * swirl) * (0.35 + 0.65 * rays) * (ring * 1.35 + 0.28 * exp(-r * 2.1));
    col += vec3(0.18, 0.78, 1.0) * inner * 0.9;
    col += vec3(1.0, 0.55, 0.18) * exp(-pow((r - 0.34) / 0.04, 2.0)) * (0.35 + 0.65 * max(0.0, sin(a * 2.0 + clock * 0.6)));
    col *= pupil * smoothstep(0.95, 0.22, r);
    return max(vec3(0.0), col);
}

vec3 sampleVideo(vec2 uv) {
    vec2 vuv = uv;
    float canvasAspect = resolution.x / max(1.0, resolution.y);
    float vidAspect = videoSize.x / max(1.0, videoSize.y);

    if (fitMode == 0) {
        if (canvasAspect > vidAspect) {
            float scale = vidAspect / canvasAspect;
            vuv.y = (vuv.y - 0.5) * scale + 0.5;
        } else {
            float scale = canvasAspect / vidAspect;
            vuv.x = (vuv.x - 0.5) * scale + 0.5;
        }
    } else if (fitMode == 1) {
        if (canvasAspect > vidAspect) {
            float scale = canvasAspect / vidAspect;
            vuv.x = (vuv.x - 0.5) * scale + 0.5;
        } else {
            float scale = vidAspect / canvasAspect;
            vuv.y = (vuv.y - 0.5) * scale + 0.5;
        }
    }

    if (vuv.x < 0.0 || vuv.x > 1.0 || vuv.y < 0.0 || vuv.y > 1.0) return vec3(0.0);
    float sx = flipX > 0.5 ? (1.0 - vuv.x) : vuv.x;
    return texture(videoTex, vec2(sx, 1.0 - vuv.y)).rgb;
}

vec3 sampleSource(vec2 uv) {
    if (sceneShape != 0) return sceneColor(vec2(flipX > 0.5 ? 1.0 - uv.x : uv.x, uv.y), clock);
    return useDemo > 0.5 ? demoFrame(uv) : sampleVideo(uv);
}

void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    vec3 col = sampleSource(uv);

    // Unsharp mask for crisp silhouettes, eyes, and fine line art in ASCII
    if (sharpness > 0.001) {
        vec2 t = 1.0 / max(vec2(1.0), resolution);
        vec3 neighbors = (
            sampleSource(uv + vec2(t.x, 0.0)) +
            sampleSource(uv - vec2(t.x, 0.0)) +
            sampleSource(uv + vec2(0.0, t.y)) +
            sampleSource(uv - vec2(0.0, t.y))
        ) * 0.25;
        col = clamp(col + (col - neighbors) * sharpness * 1.35, 0.0, 1.0);
    }

    // Contrast & gamma adjustment
    col = clamp((col - 0.5) * contrast + 0.5, 0.0, 1.0);
    col = pow(max(col, vec3(0.0001)), vec3(1.0 / max(0.25, gammaVal)));

    // Saturation using natural perceptual luminance
    float pLum = dot(col, vec3(0.26, 0.56, 0.18));
    col = mix(vec3(pLum), col, saturation);

    // Optional luminance inversion (for bright-background videos)
    if (invertLum > 0.5) {
        col = vec3(1.0) - clamp(col, 0.0, 1.0);
    }

    // Subtle radial vignette
    if (vignette > 0.001) {
        vec2 centered = (uv - 0.5) * 2.0;
        float vig = 1.0 - smoothstep(0.55, 1.55, length(centered));
        col *= mix(1.0, vig, vignette);
    }

    frag = vec4(max(vec3(0.0), col), 1.0);
}`,

blur: `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 delta;
uniform vec2 resolution;
out vec4 frag;
void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    vec3 g = texture(source, uv).rgb * 0.227027;
    g += (texture(source, uv + delta * 1.384615).rgb + texture(source, uv - delta * 1.384615).rgb) * 0.316216;
    g += (texture(source, uv + delta * 3.230769).rgb + texture(source, uv - delta * 3.230769).rgb) * 0.07027;
    frag = vec4(g, 1.0);
}`,

ink: `#version 300 es
precision highp float;
uniform sampler2D scene;
uniform sampler2D videoTex;
uniform sampler2D atlas;
uniform sampler2D glow;
uniform sampler2D labels;
uniform float labelMode;
uniform vec2 resolution;
uniform vec2 videoSize;
uniform int fitMode;
uniform float flipX;
uniform float useDemo;
${studioSceneGLSL}
uniform float comparePos;
uniform bool textFrame;
uniform vec2 cells;
uniform vec4 fx;           // x=scramble, y=matrix, z=pulse, w=unused
uniform float glyphCount;
uniform float brightness;
uniform float threshold;
uniform float dither;
uniform float clock;
uniform float bloom;
uniform float bloomStrength;
uniform float crt;
uniform float glitch;
uniform int colorMode;     // 0=original, 1=tinted, 2=mono, 3=matrix, 4=amber, 5=cyber
uniform vec3 tintColor;
uniform vec3 bgColor;
out vec4 frag;

float hash(vec2 p) {
    vec3 h = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
}

vec3 sampleOrig(vec2 uv) {
    if (sceneShape != 0) return sceneColor(vec2(flipX > 0.5 ? 1.0 - uv.x : uv.x, uv.y), clock);
    if (useDemo > 0.5) return texture(scene, uv).rgb;
    vec2 vuv = uv;
    float canvasAspect = resolution.x / max(1.0, resolution.y);
    float vidAspect = videoSize.x / max(1.0, videoSize.y);
    if (fitMode == 0) {
        if (canvasAspect > vidAspect) {
            float s = vidAspect / canvasAspect;
            vuv.y = (vuv.y - 0.5) * s + 0.5;
        } else {
            float s = canvasAspect / vidAspect;
            vuv.x = (vuv.x - 0.5) * s + 0.5;
        }
    } else if (fitMode == 1) {
        if (canvasAspect > vidAspect) {
            float s = canvasAspect / vidAspect;
            vuv.x = (vuv.x - 0.5) * s + 0.5;
        } else {
            float s = vidAspect / canvasAspect;
            vuv.y = (vuv.y - 0.5) * s + 0.5;
        }
    }
    if (vuv.x < 0.0 || vuv.x > 1.0 || vuv.y < 0.0 || vuv.y > 1.0) return bgColor;
    float sx = flipX > 0.5 ? (1.0 - vuv.x) : vuv.x;
    return texture(videoTex, vec2(sx, 1.0 - vuv.y)).rgb;
}

void main() {
    vec2 screen = gl_FragCoord.xy / resolution;

    // Optional full-resolution Original <-> ASCII wipe compare
    if (comparePos > 0.004 && screen.x < comparePos) {
        vec3 orig = sampleOrig(screen);
        float line = smoothstep(0.0028, 0.0, abs(screen.x - comparePos));
        frag = vec4(mix(orig, vec3(0.54, 0.85, 0.98), line), 1.0);
        return;
    }

    vec2 uv = screen;
    float burst = 0.0;
    if (glitch > 0.5) {
        float tick = floor(clock * 8.0);
        if (hash(vec2(tick, 10.0)) > 0.90) {
            burst = step(0.84, hash(vec2(floor(uv.y * 31.0), tick)));
            uv.x += burst * (hash(vec2(floor(uv.y * 17.0), tick)) - 0.5) * 0.036;
        }
    }

    vec2 a = uv * cells;
    vec2 cell = floor(a);
    vec2 st = fract(a);
    vec2 center = (cell + 0.5) / cells;

    vec3 raw = texture(scene, center).rgb;
    float perceptual = dot(raw, vec3(0.26, 0.56, 0.18));
    float peak = max(raw.r, max(raw.g, raw.b));
    float lum = mix(perceptual, peak, 0.55);

    float trail = fract(hash(vec2(cell.x, 4.0)) + (1.0 - center.y) * 0.88 + clock * 0.22);
    float change = max(fx.x, fx.y * step(0.82, trail));

    float value = clamp(0.98 * sqrt(max(0.0, lum)) + (hash(cell) - 0.5) * 0.18 * dither, 0.0, 0.999);
    float index = floor(glyphCount * mix(value, hash(cell + floor(clock * 6.0)), change));

    if (textFrame) {
        frag = vec4(lum > threshold ? (index + 1.0) / 255.0 : 0.0, 0.0, 0.0, 1.0);
        return;
    }

    vec2 tile = vec2(mod(index, 8.0), floor(index / 8.0));
    vec2 dim = vec2(8.0, 8.0);
    float ink = textureGrad(
        atlas,
        (tile + vec2(st.x, 1.0 - st.y)) / dim,
        vec2(cells.x / resolution.x / 8.0, 0.0),
        vec2(0.0, -cells.y / resolution.y / 8.0)
    ).r;
    ink = smoothstep(0.082, 0.68, ink);

    // Apply color mode while preserving luminance shading
    vec3 col = raw;
    if (colorMode == 1) {
        col = tintColor * lum * 1.45;
    } else if (colorMode == 2) {
        col = vec3(lum * 1.35);
    } else if (colorMode == 3) {
        col = mix(vec3(0.05, 0.55, 0.16), vec3(0.68, 1.0, 0.72), pow(clamp(lum, 0.0, 1.0), 1.4)) * (0.28 + lum * 1.45);
    } else if (colorMode == 4) {
        col = mix(vec3(0.65, 0.22, 0.02), vec3(1.0, 0.82, 0.36), clamp(lum, 0.0, 1.0)) * (0.25 + lum * 1.45);
    } else if (colorMode == 5) {
        col = mix(vec3(0.08, 0.90, 1.0), vec3(1.0, 0.22, 0.78), smoothstep(0.18, 0.85, lum + 0.12 * sin(center.x * 4.0 + clock))) * (0.30 + lum * 1.45);
    }

    // Crisp character brightening (matching OCULUS 3.2 look)
    col *= (1.42 + 0.45 * (1.0 - clamp(lum, 0.0, 1.0)));

    if (bloom > 0.5) {
        vec3 g = texture(glow, center).rgb;
        float glum = mix(dot(g, vec3(0.26, 0.56, 0.18)), max(g.r, max(g.g, g.b)), 0.55);
        if (colorMode == 1) g = tintColor * glum * 1.3;
        else if (colorMode == 2) g = vec3(glum * 1.2);
        else if (colorMode == 3) g = vec3(0.15, 0.95, 0.32) * glum;
        else if (colorMode == 4) g = vec3(1.0, 0.56, 0.12) * glum;
        else if (colorMode == 5) g = mix(vec3(0.08, 0.9, 1.0), vec3(1.0, 0.22, 0.78), lum) * glum;
        col += g * bloomStrength;
    }

    col *= 1.0 + fx.z * 0.32 * pow(max(0.0, cos(clock * 7.5)), 16.0) + fx.y * 0.72 * pow(trail, 7.0);
    if (crt > 0.5) col *= 0.83 + 0.17 * cos(3.14159265 * gl_FragCoord.y);
    if (burst > 0.5) {
        col.r += 0.40 * lum;
        col.b += 0.18 * lum;
    }

    float mask = ink * smoothstep(threshold, threshold + 0.045, lum);
    vec3 fg = clamp(col * brightness, 0.0, 1.0);
    vec3 result = mix(bgColor, fg, mask);

    if (comparePos > 0.004 && comparePos < 0.996) {
        float line = smoothstep(0.0028, 0.0, abs(screen.x - comparePos));
        result = mix(result, vec3(0.54, 0.85, 0.98), line);
    }

    if (labelMode > 0.5) {
        vec4 letters = texture(labels, vec2(screen.x, 1.0 - screen.y));
        result = mix(result, letters.rgb, letters.a);
    }

    frag = vec4(result, 1.0);
}`
};
