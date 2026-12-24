// {"title":"Deep Nebula","category":"Space and globes","settings":{"gas":["Gas","#ff5d8f"],"deep":["Dust","#3a5bff"],"density":["Density",1,0.3,1.6]}}
vec3 scene(vec2 uv,vec2 p){
  vec2 m=(M-.5)*.12;vec2 q=p*1.5+m+vec2(T*.006,0.);
  vec2 w=vec2(fbm(q+vec2(0.,T*.02)),fbm(q+vec2(5.2,1.3)));vec2 v=vec2(fbm(q+3.2*w+vec2(1.7,9.2)),fbm(q+3.*w+vec2(8.3,2.8)-T*.015));
  float f=fbm(q+3.4*v);vec3 c=vec3(.008,.008,.022);
  c+=deep*pow(f,2.)*1.1*density;c+=gas*pow(clamp(v.x*1.25,0.,1.),4.5)*2.*density;c+=vec3(1.,.8,.55)*pow(clamp(f*w.y*1.9,0.,1.),4.)*2.2*density;
  c*=smoothstep(.12,.62,v.y+.12);
  c+=stars(p+m*.3,34.)*.7+stars(p+m*.7+5.,17.)*1.1+stars(p+m+9.,8.)*1.6;
  vec2 h=p-vec2(.42,.12)-m;float g=.0022/(abs(h.x*h.y)*22.+dot(h,h)*1.3+.0012);c+=vec3(.75,.86,1.)*g;
  return 1.-exp(-c*1.5);}
