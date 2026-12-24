// {"title":"Night Drive","category":"Space and globes","settings":{"grid":["Grid","#ff3fb4"],"sunTop":["Sun top","#ffd65c"],"sunLow":["Sun bottom","#ff2f8e"]}}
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
