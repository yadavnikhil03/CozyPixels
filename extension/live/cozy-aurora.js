// CozyPixels original wallpaper. MIT License.
const settings = {"strength":1,"low":"#2dffa0","high":"#8a4dff","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform float strength;
uniform vec3 low;
uniform vec3 high;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
vec3 sky(vec2 p){
  vec3 c=mix(vec3(.012,.03,.07),vec3(.004,.007,.025),smoothstep(-.1,.7,p.y));
  c+=stars(p+M.x*.01,26.)*.8+stars(p+3.7+M.x*.02,14.);
  float x=p.x+(M.x-.5)*.25;
  for(int i=0;i<3;i++){float k=float(i);
    float base=.02+k*.09+.10*sin(x*(1.6+k*.5)+T*.10+k*2.1)+.06*noise(vec2(x*3.+k*9.,T*.13));
    float h=(p.y-base);
    float rays=.35+.65*pow(noise(vec2(x*(17.+k*7.)+T*.22,T*.11+k*5.)),1.4);
    float band=smoothstep(-.012,.03,h)*exp(-max(h,0.)*(5.2-k*.8));
    c+=mix(low,high,smoothstep(.02,.34,h))*band*rays*strength*(.75-.16*k);}
  return c;}
float ridge(float x,float s,float k){return fbm(vec2(x*s+k,k))*.34+abs(noise(vec2(x*s*2.3+k,1.))-.5)*.08;}
vec3 scene(vec2 uv,vec2 p){
  float shore=-.24;vec2 q=p;bool water=p.y<shore;
  if(water){q.y=2.*shore-p.y;q.x+=(noise(vec2(p.x*8.,p.y*60.+T*.5))-.5)*.05*(shore-p.y+.05)*4.;}
  vec3 c=sky(q);
  float far=shore-.03+ridge(q.x+(M.x-.5)*.04,1.5,3.),near=shore-.09+ridge(q.x+(M.x-.5)*.08,2.6,11.);
  c=mix(c,vec3(.018,.05,.075)+low*.02,smoothstep(.003,-.003,q.y-far));
  float trees=near+.022*abs(fract(q.x*46.)-.5)*hash(vec2(floor(q.x*46.),2.))*2.;
  c=mix(c,vec3(.004,.012,.02),smoothstep(.002,-.002,q.y-trees));
  if(water){float d=shore-p.y;c=c*(.72-d*.7)+vec3(.0,.012,.02);c+=low*.02*smoothstep(.02,.0,d);}
  return c;}

void main(){vec2 uv=gl_FragCoord.xy/R;vec3 c=scene(uv,(gl_FragCoord.xy-.5*R)/R.y);gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/200.,1.);}`;
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
const compile = (type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
};
const program = gl.createProgram();
gl.attachShader(program, compile(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
gl.linkProgram(program);
gl.useProgram(program);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.bindAttribLocation(program, 0, 'p');
gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
const at = (name) => gl.getUniformLocation(program, name);
function resize() {
  // Soft scenes don't need every pixel of a 4K screen.
  const scale = Math.min(1, Math.sqrt(1.7e6 / (innerWidth * innerHeight)));
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
addEventListener('resize', resize);
resize();
const target = [0.5, 0.5];
const mouse = [0.5, 0.5];
addEventListener('pointermove', (e) => { target[0] = e.clientX / innerWidth; target[1] = 1 - e.clientY / innerHeight; });
window.livelyPropertyListener = (name, value) => { if (name in settings) settings[name] = value; };
let time = 40;
// In the past, so the first picture appears at once.
let last = performance.now() - 100;
(function frame(now) {
  requestAnimationFrame(frame);
  // 40 pictures a second look smooth here and leave the computer cool.
  if (now - last < 23) return;
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += delta * settings.speed;
  for (const i of [0, 1]) mouse[i] += (target[i] - mouse[i]) * Math.min(1, delta * 4);
  gl.uniform2f(at('R'), canvas.width, canvas.height);
  gl.uniform1f(at('T'), time);
  gl.uniform2f(at('M'), mouse[0], mouse[1]);
  for (const [name, value] of Object.entries(settings)) {
    if (typeof value === 'string') {
      const n = parseInt(value.slice(1), 16);
      gl.uniform3f(at(name), (n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    } else if (name !== 'speed') gl.uniform1f(at(name), Number(value));
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
})(performance.now());
