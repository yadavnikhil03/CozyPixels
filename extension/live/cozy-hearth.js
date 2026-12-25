// CozyPixels original wallpaper. MIT License.
const settings = {"heat":1,"flame":"#ff6a1f","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform float heat;
uniform vec3 flame;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
vec3 fire(vec2 q){float y=q.y;float w=(fbm(vec2(q.x*3.5,y*2.2-T*1.15))-.5);q.x+=w*.32*smoothstep(0.,.5,y)+(M.x-.5)*.05*y;
  float n=fbm(vec2(q.x*7.,y*3.6-T*1.9))*.75+fbm(vec2(q.x*15.,y*7.-T*2.8))*.35;float shape=(1.-pow(abs(q.x)/(.36*heat),2.))*1.05-y*1.75/heat;
  float f=clamp(shape+n*.95-.62,0.,1.)*smoothstep(-.045,.03,y);vec3 c=flame*smoothstep(0.,.45,f)*1.5+vec3(1.,.72,.2)*smoothstep(.28,.75,f)+vec3(1.,.95,.8)*smoothstep(.68,1.1,f);return c;}
vec3 scene(vec2 uv,vec2 p){
  float fl=.82+.18*noise(vec2(T*2.6,1.))+.08*noise(vec2(T*8.,4.));vec2 b=p*vec2(9.,19.);b.x+=.5*mod(floor(b.y),2.);vec2 i=floor(b),f=abs(fract(b)-.5);
  float mortar=smoothstep(.5,.43,f.x)*smoothstep(.5,.40,f.y);vec3 c=mix(vec3(.05,.03,.03),mix(vec3(.21,.085,.06),vec3(.30,.13,.09),hash(i)),mortar)*(.75+.4*noise(p*60.));
  vec2 q=p+vec2(0.,.12);float arch=box(q,vec2(.47,.27),.10);float lit=exp(-max(arch,0.)*4.2)*fl;c*=.12+lit*flame*2.4+lit*.35;
  float frame=smoothstep(.034,.03,arch)*smoothstep(-.002,.002,arch);c=mix(c,vec3(.045,.035,.035)+flame*.35*fl*smoothstep(.03,.0,arch),frame);
  if(arch<0.){vec3 in_=vec3(.018,.009,.008)+flame*.16*fl*exp(-length(q-vec2(0.,-.12))*4.);
    in_+=fire(vec2(q.x,q.y+.19));
    for(int k=0;k<3;k++){float s=float(k)-1.;vec2 l=q-vec2(s*.15,-.205+.035*abs(s-.0)*-1.+.03);float an=s*.35;l=mat2(cos(an),-sin(an),sin(an),cos(an))*l;float d=box(l,vec2(.17,.027),.026);
      float bark=noise(vec2(l.x*30.,l.y*150.+s*9.));vec3 wood=mix(vec3(.045,.02,.013),vec3(.14,.055,.03),bark);float ember=pow(noise(vec2(l.x*24.+T*.12,l.y*60.+s*7.)),3.);wood+=flame*ember*1.6*fl+flame*.35*smoothstep(-.01,.03,l.y);in_=mix(in_,wood,smoothstep(.003,-.003,d));}
    for(int k=0;k<14;k++){float n=float(k);vec2 h=hash2(vec2(n,8.));float t=fract(T*(.10+h.x*.14)+h.y);vec2 e=vec2((h.x-.5)*.45+.05*sin(t*11.+n),-.16+t*.46);in_+=vec3(1.,.55,.18)*smoothstep(.0042,.0,length(q-e))*(1.-t)*2.;}
    c=in_;}
  float mt=box(p-vec2(0.,.265),vec2(.66,.032),.008);c=mix(c,(vec3(.17,.085,.05)*(.7+.5*noise(vec2(p.x*7.,p.y*120.)))*(.24+lit*1.4)),smoothstep(.003,-.003,mt));
  float fy=-.445;if(p.y<fy){float z=.12/(fy-p.y+.06);float pl=smoothstep(.47,.5,abs(fract(p.x*z*3.)-.5));c=mix(vec3(.13,.065,.04),vec3(.03,.015,.01),pl)*(.6+.6*noise(vec2(p.x*z*18.,z*3.)));c*=.12+flame*2.2*fl*exp(-abs(p.x)*2.2);}
  return c*(1.-.3*dot(p,p));}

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
