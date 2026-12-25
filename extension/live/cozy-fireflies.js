// CozyPixels original wallpaper. MIT License.
const settings = {"count":1,"light":"#ffd75e","mist":"#3f8f8a","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform float count;
uniform vec3 light;
uniform vec3 mist;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
float trunk(vec2 p,float s,float k){float x=p.x*s+k*7.3;float i=floor(x);vec2 h=hash2(vec2(i,k));float w=.05+.09*h.x;float lean=(h.y-.5)*.22*p.y+.03*sin(p.y*7.+h.x*30.);float d=abs(fract(x)-.5-(h.x-.5)*.5-lean);w*=1.+.5*smoothstep(-.1,-.5,p.y);
  float br=smoothstep(.012,.0,abs(p.y-.1-h.y*.3-(fract(x)-.5)*(h.x>.5?.8:-.7)))*step(d,.34)*step(.35,h.y);return max(smoothstep(w,w-.02,d),br*.9);}
vec3 scene(vec2 uv,vec2 p){
  float m=M.x-.5;vec3 c=mix(mist*.42,vec3(.018,.045,.075),smoothstep(-.35,.55,p.y));c+=vec3(.55,.75,.75)*.33*exp(-length(p-vec2(-.25,.24))*3.2);
  for(int i=0;i<4;i++){float k=float(i);float s=9.-k*2.;vec2 q=p+vec2(m*(.03+k*.05),0.);
    vec3 tc=mix(mist*.24+.01,vec3(.006,.013,.02),k/3.);c=mix(c,tc,trunk(q,s,k+1.));
    float g=-.36-k*.025+.05*fbm(vec2(q.x*4.+k*9.,k))+.035*hash(vec2(floor(q.x*190.),k))*abs(sin(q.x*190.*3.1416));c=mix(c,tc,smoothstep(.004,-.004,q.y-g));
    c+=mist*(.10-.018*k)*fbm(vec2(q.x*2.-T*.03*(k+1.),q.y*4.+k*3.))*smoothstep(.15,-.4,p.y);
    for(int j=0;j<7;j++){float n=float(j)+k*7.;vec2 h=hash2(vec2(n,3.));if(h.y>count*.75)continue;
      vec2 f=vec2((h.x-.5)*2.1+.13*sin(T*.21*(1.+h.y)+n),-.18+h.y*.34+.08*sin(T*.33+n*2.4))+vec2(m*(.03+k*.05),0.);f+=(vec2((M.x-.5)*R.x/R.y,M.y-.5)-f)*.12*exp(-length(vec2((M.x-.5)*R.x/R.y,M.y-.5)-f)*2.);
      float d=length(p-f);float b=pow(.5+.5*sin(T*(.8+h.x)+n*3.),3.);c+=light*b*(.0000085*(6.+k*9.)/(d*d+.00002)+.05*exp(-d*22.));}}
  return c*(1.-.35*dot(p,p));}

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
