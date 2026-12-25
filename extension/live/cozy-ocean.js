// CozyPixels original wallpaper. MIT License.
const settings = {"sun":0.32,"waves":1,"glow":"#ff8a4c","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform float sun;
uniform float waves;
uniform vec3 glow;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
vec3 sky(vec2 p,vec2 s){
  float h=clamp(p.y*1.5,0.,1.);vec3 c=mix(mix(glow,vec3(1.,.78,.55),.25)*.95,vec3(.16,.18,.42),pow(h,.55));
  c=mix(c,vec3(.05,.07,.2),smoothstep(.3,1.1,h)*(1.-sun*.6));
  float d=length(p-s);c+=vec3(1.,.72,.42)*exp(-d*5.)*.75+vec3(1.,.93,.8)*smoothstep(.062,.055,d);
  float cl=fbm(vec2(p.x*1.6+T*.012,p.y*6.+2.));c=mix(c,mix(glow,vec3(1.,.72,.62),.45),smoothstep(.5,.85,cl)*.55*smoothstep(.02,.16,p.y));
  return c;}
float sea(vec2 q){float h=0.,a=.5;for(int i=0;i<5;i++){q=mat2(.82,.57,-.57,.82)*q;h+=a*(1.-abs(sin(q.x+noise(q*.8+T*.3)*1.7+T*(.6+a))));q*=1.75;a*=.52;}return h;}
vec3 scene(vec2 uv,vec2 p){
  float hz=-.06;p.y-=hz;p.x+=(M.x-.5)*.06;vec2 s=vec2(.18,.03+sun*.36);
  if(p.y>0.)return sky(p,s);
  float z=.16/(-p.y+.004);vec2 q=vec2(p.x*z*2.2,z*2.2-T*.25);float e=.03+.006*z;
  float a=sea(q),bx=sea(q+vec2(e,0.)),by=sea(q+vec2(0.,e));vec2 n=vec2(a-bx,a-by)/e*waves*.16/(1.+z*.12);
  vec2 r=vec2(p.x+n.x*.35,-p.y*.9+abs(n.y)*.22+.02);vec3 c=sky(r,s)*vec3(.62,.6,.72);
  float fres=.25+.75*exp(p.y*5.);c=mix(vec3(.012,.045,.10)+a*vec3(.0,.03,.045),c,fres);
  float g=exp(-abs(p.x-s.x+n.x*.5)*(7.+p.y*4.))*pow(clamp(a*.95,0.,1.),4.);c+=vec3(1.,.72,.42)*g*1.6*(.5+sun*.5);
  return mix(c,sky(vec2(p.x,.004),s),exp(p.y*38.)*.8);}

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
