// CozyPixels original wallpaper. MIT License.
const settings = {"amount":0.75,"warm":"#ff9a4a","cool":"#4aa8ff","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform float amount;
uniform vec3 warm;
uniform vec3 cool;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
vec3 city(vec2 p){
  vec3 c=mix(vec3(.05,.045,.10),vec3(.012,.018,.05),smoothstep(-.5,.5,p.y));
  c+=warm*.16*exp(-pow((p.y+.22)*4.,2.));
  for(int k=0;k<3;k++){float s=3.2+float(k)*2.1;vec2 g=p*s+vec2(float(k)*4.7+(M.x-.5)*(1.2-float(k)*.3),float(k)*2.3);vec2 i=floor(g),f=fract(g)-.5;vec2 h=hash2(i+float(k)*17.);
    float on=step(.42,h.y)*smoothstep(.45,.0,abs(p.y+.12));float r=.17+.16*h.x;float d=length(f-(h-.5)*.35);
    vec3 col=mix(warm,h.x>.62?cool:vec3(1.,.25,.32),step(.55,h.x));
    c+=col*on*(smoothstep(r,r-.07,d)*.34+smoothstep(r-.05,r,d)*smoothstep(r+.02,r,d)*.22)*(.75+.25*sin(T*.4+h.y*50.));}
  return c;}
// Each lane holds one runner that slides in uneven steps and leaves a thinning wet track.
vec2 lane(vec2 p,float t,float seed){float n=11.;float id=floor(p.x*n);vec2 h=hash2(vec2(id,seed));if(h.y>amount)return vec2(0.);
  float phase=t*(.05+.07*h.x)+h.y*9.;float turn=floor(phase);float u=fract(phase);float fall=u+.035*sin(u*43.+h.x*20.)+.02*sin(u*17.);
  float y=.75-fall*1.5;float cx=(id+.5+(hash(vec2(id,turn))-.5)*.4)/n+.010*(noise(vec2(p.y*7.,id+turn))-.5)*2.;
  vec2 d=vec2(p.x-cx,p.y-y);float r=.011+.007*h.x;float drop=smoothstep(r,r*.35,length(d*vec2(1.,d.y>0.?.62:1.)));
  float above=clamp(d.y/.75,0.,1.);float wet=step(0.,d.y)*smoothstep(r*.8*(1.-above),0.,abs(d.x))*(1.-above);
  float seg=floor(p.y*75.);float bit=hash(vec2(seg,id+turn*3.));float bead=step(.62,bit)*smoothstep(r*.55*bit,0.,length(vec2(d.x+(bit-.8)*.008,(fract(p.y*75.)-.5)/75.)))*wet;
  return vec2(drop+bead*.8,wet);}
float still(vec2 p,float t){vec2 g=p*30.;vec2 i=floor(g);vec2 h=hash2(i+3.);float life=fract(t*.045*(1.+h.y)+h.x*7.);return step(1.-amount*.7,h.x)*smoothstep(.10+.24*h.y,.0,length(fract(g)-.5-(h-.5)*.5))*smoothstep(0.,.15,life)*smoothstep(1.,.75,life);}
float water(vec2 p){return clamp(lane(p,T,1.).x+lane(p*1.45+.37,T*1.2,5.).x+still(p,T)*.75,0.,1.4);}
vec3 scene(vec2 uv,vec2 p){
  vec2 e=vec2(.0025,0.);float d=water(p);vec2 n=vec2(water(p+e)-d,water(p+e.yx)-d);
  float t=max(lane(p,T,1.).y,lane(p*1.45+.37,T*1.2,5.).y);
  vec3 fog=city(p)*.75+vec3(.028,.032,.055);
  vec3 clear=city(p*.92-n*.9)*1.35;
  vec3 c=mix(fog,clear,clamp(d*1.6+t*.45,0.,1.));
  c+=smoothstep(.15,.6,n.y-n.x)*.28;
  return c*(1.-.45*dot(p,p));}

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
