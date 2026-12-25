// CozyPixels original wallpaper. MIT License.
const settings = {"snow":1,"window":"#ffb14a","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform float snow;
uniform vec3 window;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
float tree(vec2 p,float h){p.y/=h;if(p.y<0.||p.y>1.)return 0.;float w=(1.-p.y)*.30*(.62+.38*fract(-p.y*5.));return smoothstep(.01,-.01,abs(p.x)/h-w*(.92+.1*sin(p.y*60.)));}
vec3 scene(vec2 uv,vec2 p){
  float m=M.x-.5;vec3 c=mix(vec3(.16,.22,.40),vec3(.018,.03,.10),smoothstep(-.25,.55,p.y));c+=stars(p,28.)*.7;
  float md=length(p-vec2(.52-m*.02,.30));c+=vec3(.9,.94,1.)*smoothstep(.052,.049,md)*(.86+.14*noise(p*50.))+vec3(.5,.62,.9)*.3*exp(-md*5.);
  for(int i=0;i<3;i++){float k=float(i);vec2 q=p+vec2(m*(.03+.04*k),0.);float g=-.02-k*.135+.12*(fbm(vec2(q.x*(1.5+k*.35)+k*6.,k+2.))-.45);
    for(int j=0;j<2;j++){float s=9.-k*2.2;float x=q.x*s+float(j)*.5+k*3.;float id=floor(x);vec2 h=hash2(vec2(id+float(j)*31.,k));float tx=(id+.5+(h.x-.5)*.5-float(j)*.5-k*3.)/s;float gy=-.02-k*.135+.12*(fbm(vec2(tx*(1.5+k*.35)+k*6.,k+2.))-.45);
      float keep=step(.22,h.y)*(k>1.5?step(.30,abs(tx+.22)):1.);float t=tree(vec2(q.x-tx,q.y-gy+.012),(.11+.10*h.y)*(1.+k*.42))*keep;vec3 tc=mix(vec3(.10,.17,.30),vec3(.022,.05,.095),k/2.);tc=mix(tc,vec3(.62,.72,.92)*(.55+.2*k),smoothstep(.55,.9,noise(q*vec2(70.,110.)+h*9.))*.55);c=mix(c,tc,t);}
    vec3 sc=mix(vec3(.30,.40,.62),vec3(.60,.70,.93),k/2.);sc*=.75+.5*smoothstep(-.14,.0,q.y-g);sc+=.05*noise(q*vec2(30.,90.));c=mix(c,sc,smoothstep(.003,-.003,q.y-g));
    if(i==2){vec2 h=q-vec2(-.22,g*0.-.265);float wall=max(abs(h.x)-.115,abs(h.y-.045)-.062);c+=window*.34*exp(-length((h-vec2(0.,-.04))*vec2(1.,1.9))*6.5);
      vec3 log=vec3(.14,.075,.05)*(.65+.5*abs(sin(h.y*190.)));c=mix(c,log,smoothstep(.002,-.002,wall));
      float roof=max(abs(h.x)*.62+(h.y-.19),-(h.y-.095));c=mix(c,vec3(.80,.87,1.)*.86,smoothstep(.002,-.002,roof));float ch=max(abs(h.x-.062)-.013,abs(h.y-.175)-.032);c=mix(c,vec3(.12,.08,.08),smoothstep(.002,-.002,ch));
      float fl=.92+.08*noise(vec2(T*3.,2.));vec2 w=vec2(abs(h.x)-.066,h.y-.047);float wn=max(abs(w.x)-.021,abs(w.y)-.021);float bar=min(abs(w.x),abs(w.y));c=mix(c,window*1.25*fl*mix(.35,1.,smoothstep(.0012,.0026,bar)),smoothstep(.0015,-.0015,wn));float dr=max(abs(h.x)-.018,abs(h.y-.022)-.038);c=mix(c,vec3(.27,.10,.06),smoothstep(.0015,-.0015,dr));
      for(int s=0;s<5;s++){float t=fract(T*.05+float(s)*.2);vec2 o=vec2(.062+.10*t*t+.012*sin(t*9.+T*.3),.21+t*.24);c=mix(c,vec3(.55,.62,.8),.20*(1.-t)*smoothstep(.02+.055*t,.0,length(h-o)));}}}
  for(int i=0;i<5;i++){float k=float(i);float s=6.+k*5.;vec2 q=(p+vec2(m*.3/(k+1.),0.))*s;q.y+=T*(1.1-k*.09);q.x+=sin(T*.35+k*2.+q.y*.35)*.55;vec2 id=floor(q);vec2 h=hash2(id+k*19.);float d=length(fract(q)-.5-(h-.5)*.6);c+=vec3(.9,.95,1.)*smoothstep(.095*(.4+h.x),.0,d)*step(1.-.55*snow,h.y)*(.85-k*.1);}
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
