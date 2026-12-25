// CozyPixels original wallpaper. MIT License.
const settings = {"shallow":"#19c3c9","sand":"#e9cf9a","ripple":1,"speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform vec3 shallow;
uniform vec3 sand;
uniform float ripple;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
// Light gathers where drifting cells of the surface meet.
float cells(vec2 p,float t){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 h=hash2(i+g);float d=length(g+.5+.42*sin(t+6.28*h)-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}
float caust(vec2 p){vec2 w=vec2(noise(p*.9+T*.12),noise(p*.9-T*.1+7.))*1.1;float a=cells(p+w,T*.8),b=cells(p*1.55-w+4.,T*.95);return pow(1.-smoothstep(0.,.32,a),2.)*.75+pow(1.-smoothstep(0.,.26,b),2.)*.45;}
vec3 scene(vec2 uv,vec2 p){
  vec2 m=vec2((M.x-.5)*R.x/R.y,M.y-.5);float dm=length(p-m);vec2 r=normalize(p-m+1e-4)*sin(dm*46.-T*4.5)*exp(-dm*6.)*.012*ripple;
  vec2 q=p+r+vec2(sin(p.y*7.+T*.7),cos(p.x*6.+T*.6))*.006*ripple;float depth=smoothstep(-.75,.75,q.x*.55-q.y*.8+.22*(fbm(q*2.)-.5)*2.);
  vec3 bed=sand*(.82+.13*sin((q.x*.6+q.y+.12*noise(q*4.))*70.)*(1.-depth)+.12*noise(q*90.));
  float weed=smoothstep(.56,.72,fbm(q*3.2+4.))*depth;bed=mix(bed,vec3(.05,.23,.2),weed*.75);
  vec3 c=mix(bed*mix(vec3(1.),shallow*1.25,.5),shallow*vec3(.35,.62,.78),depth*.86);
  float k=caust(q*5.5+20.);c+=vec3(.75,1.,.95)*clamp(k,0.,1.)*.42*(1.-depth*.45);
  for(int i=0;i<16;i++){float n=float(i);vec2 h=hash2(vec2(n,5.));float g=floor(n/8.);float a=T*(.10+.03*g)+g*2.4;vec2 o=vec2(.55*cos(a)+.1*g,.27*sin(a*1.3))+(h-.5)*vec2(.34,.22)+.02*vec2(sin(T+n),cos(T*.8+n));vec2 dir=normalize(vec2(-.55*sin(a),.27*1.3*cos(a*1.3)));float dd=length(o-m);o+=normalize(o-m+1e-4)*.13*exp(-dd*dd*22.);
    vec2 l=vec2(dot(q-o,dir),dot(q-o,vec2(-dir.y,dir.x)));l.y+=.006*sin(l.x*70.+T*7.+n);vec2 ls=l+vec2(.02,.028);float body=length(l*vec2(1.,3.1))-.021;float tail=max(abs(l.y)-(-l.x-.017)*.55,max(-l.x-.036,l.x+.015));
    float sh=length(ls*vec2(1.,3.1))-.021;c*=1.-.28*smoothstep(.008,-.004,sh);vec3 fc=mix(vec3(1.,.42,.12),vec3(1.,.86,.35),h.x);fc=mix(fc,vec3(1.),smoothstep(.003,.0,abs(l.x-.004))*.8);c=mix(c,fc,smoothstep(.0025,-.0025,min(body,tail)));}
  c+=pow(noise(q*26.+T*.6)*noise(q*13.-T*.4),6.)*1.6;return c;}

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
