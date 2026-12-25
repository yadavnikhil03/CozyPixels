// CozyPixels original wallpaper. MIT License.
const settings = {"grid":"#ff3fb4","sunTop":"#ffd65c","sunLow":"#ff2f8e","speed":1};
const FRAGMENT = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 M;
uniform vec3 grid;
uniform vec3 sunTop;
uniform vec3 sunLow;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){float n=hash(p);return vec2(n,hash(p+n+7.1));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p*2.03+11.7;a*=.5;}return v;}
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;vec2 h=hash2(i);float d=length(f-(h-.5)*.7);return smoothstep(.07*h.x+.015,0.,d)*step(.72,h.y)*(.6+.4*sin(T*(1.+h.x*2.)+h.y*40.));}
vec3 scene(vec2 uv,vec2 p){
  float hz=-.08;vec3 c;p.x+=(M.x-.5)*.08;
  if(p.y>hz){float h=p.y-hz;c=mix(vec3(.30,.04,.32),vec3(.025,.015,.09),smoothstep(0.,.5,h));c+=stars(p,24.)*smoothstep(.12,.4,h);
    vec2 s=p-vec2(0.,.17);float d=length(s);float cut=step(0.,sin((s.y)*95.+T*.35)+.55+s.y*9.);float m=smoothstep(.232,.229,d)*max(cut,step(.09,s.y));
    c+=sunLow*exp(-max(d-.22,0.)*7.)*.42;c=mix(c,mix(sunLow,sunTop,smoothstep(-.2,.2,s.y)),m);
    float r=hz+.02+pow(abs(p.x)*.62,1.25)*(.25+.7*fbm(vec2(p.x*4.+20.,4.)));float r2=hz+.012+pow(abs(p.x)*.7,1.6)*(.2+.8*fbm(vec2(p.x*7.+3.,9.)));
    c=mix(c,vec3(.09,.02,.17)+grid*.22*smoothstep(.02,.0,abs(p.y-r)),smoothstep(.002,-.002,p.y-r));
    c=mix(c,vec3(.035,.01,.085)+grid*.3*smoothstep(.008,.0,abs(p.y-r2)),smoothstep(.002,-.002,p.y-r2));
  }else{float z=.12/(hz-p.y+.0015);float wx=p.x*z*4.2-(M.x-.5)*2.;float wz=z*3.+T*1.5;
    float lw=.018+z*.012;vec2 g=abs(fract(vec2(wx,wz))-.5);float l=smoothstep(.5-lw*2.,.5,g.x)+smoothstep(.5-lw*3.,.5,g.y);
    c=vec3(.03,.008,.075);c+=sunLow*.35*exp(-abs(p.x)*4.)*exp((p.y-hz)*7.);c+=grid*l*(.25+1.1*exp(-z*.22));c=mix(c,vec3(.4,.06,.36),exp((p.y-hz)*55.)*.8);}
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
