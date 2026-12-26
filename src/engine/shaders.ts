const LUM = `float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}`;
const HSV = `vec3 rgb2hsl(vec3 c){float a=max(c.r,max(c.g,c.b)),b=min(c.r,min(c.g,c.b)),d=a-b,l=(a+b)*.5,h=0.,s=0.;
if(d>1e-5){s=d/(1.-abs(2.*l-1.)+1e-5);h=a==c.r?mod((c.g-c.b)/d,6.):a==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;h/=6.;}return vec3(h,clamp(s,0.,1.),l);}
vec3 hsl2rgb(vec3 c){vec3 k=clamp(abs(mod(c.x*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.);return c.z+c.y*(k-.5)*(1.-abs(2.*c.z-1.));}`;
const HASH = `float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}`;

export const COPY = `uniform sampler2D s;void main(){o=texture(s,uv);}`;
/** Final blit to screen: flips to canvas orientation. */
export const SCREEN = `uniform sampler2D s;void main(){o=texture(s,vec2(uv.x,1.-uv.y));}`;
/** Downsample with a 4x4 tent so fine detail does not alias into the smoothing filter. */
export const DOWN = `uniform sampler2D s;uniform vec2 step_;void main(){vec4 a=vec4(0);for(int y=0;y<4;y++)for(int x=0;x<4;x++)a+=texture(s,uv+(vec2(x,y)-1.5)*step_*.25);o=a/16.;}`;
export const BLUR = `uniform sampler2D s;uniform vec2 dir;uniform float r;void main(){vec4 a=vec4(0);float w=0.;for(int i=-12;i<=12;i++){float x=float(i)/12.;float g=exp(-x*x*3.);a+=texture(s,uv+dir*x*r)*g;w+=g;}o=a/w;}`;

/** Guided filter, step 1: centred square of the picture. */
export const GF_SQ = `uniform sampler2D s;void main(){vec3 c=texture(s,uv).rgb-.5;o=vec4(c*c,1.);}`;
export const GF_A = `uniform sampler2D m,sq;uniform float eps;void main(){vec3 a=texture(m,uv).rgb-.5;vec3 v=max(texture(sq,uv).rgb-a*a,0.);float k=dot(v,vec3(.333));o=vec4(vec3(k/(k+eps)),1.);}`;
export const GF_B = `uniform sampler2D m,a;void main(){vec3 u=texture(m,uv).rgb;o=vec4(u*(1.-texture(a,uv).rgb),texture(a,uv).r);}`;

/** Skin retouch. gf: guided-filter coefficients, soft: small blur, low: wide blur, m1/m2 region masks. */
export const SKIN_FS = LUM + `uniform sampler2D s,gf,soft,low,m1,m2;uniform vec3 tone;uniform float smooth_,texture_,even_,bright,rosy,matte,dewy,dark,lines,teeth,eyeB,eyeD,body;
vec2 cc(vec3 c){return vec2(dot(c,vec3(-.169,-.331,.5)),dot(c,vec3(.5,-.419,-.081)));}
void main(){vec4 src=texture(s,uv);vec3 c=src.rgb;vec4 a=texture(m1,uv),b=texture(m2,uv);vec3 sf=texture(soft,uv).rgb,lw=texture(low,uv).rgb;
vec2 d=cc(sf)-cc(tone);float near=exp(-dot(d,d)*160.)*smoothstep(.08,.22,lum(sf));
float skin=max(a.r*smoothstep(.12,.5,near),body*smoothstep(.45,.8,near)*(1.-a.g)*(1.-b.r)*(1.-a.b));
vec4 g=texture(gf,uv);vec3 q=clamp(g.a*c+g.rgb,0.,1.);
vec3 fine=c-sf;
/* dark spots are pulled up harder than bright detail, which is what clears blemishes */
vec3 hp=c-lw;float spot=smoothstep(.015,.09,-lum(hp))*(1.-smoothstep(.14,.3,-lum(hp)));
float sm=smooth_;float red=smoothstep(.015,.06,(c.r-c.g)-(lw.r-lw.g));vec3 t=mix(q,mix(q,lw,.7),spot*mix(.25,1.,red)*pow(sm,.6));
vec3 r=mix(c,t+fine*texture_*1.1*(1.-spot*red*.8),skin*(sm*.62+.2*smoothstep(0.,.3,sm)));
/* even tone: move low-frequency colour towards the average skin colour, keep light */
vec3 shift=(tone-lw)-(lum(tone)-lum(lw));r+=shift*skin*even_*.6;
/* lighten with a curve that protects highlights */
vec3 up=1.-pow(1.-clamp(r,0.,1.),vec3(1.+bright*.55));up=mix(up,vec3(lum(up)),bright*.10);r=mix(r,up,skin);
r=mix(r,clamp(r*vec3(1.035,.985,.99)+vec3(.018,-.004,.004),0.,1.),skin*rosy*1.6);
float hi=smoothstep(lum(tone)+.10,lum(tone)+.34,lum(r));r=mix(r,mix(r,tone*1.12+(r-lw)*.5,.7),hi*matte*skin);
r+=smoothstep(lum(tone)-.02,lum(tone)+.28,lum(lw))*skin*dewy*.16*(1.-r);
/* under-eye and smile lines: lift only where darker than the surrounding skin */
float lift=clamp(lum(tone)*.98-lum(q),0.,.35);r=mix(r,r+(tone/max(lum(tone),.05))*lift*.85,b.g*dark);r=mix(r,mix(r,tone*lum(r)/max(lum(tone),.05),.45),b.g*dark);
vec3 ln=mix(r,lw+fine*.4,.8);ln+=clamp(lum(tone)*.97-lum(lw),0.,.2)*.6;r=mix(r,max(r,ln),b.b*lines);
/* teeth: only bright, low-red pixels inside the mouth */
float ty=smoothstep(.28,.5,lum(c))*(1.-smoothstep(.22,.42,c.r-c.g));vec3 tw=mix(r,vec3(lum(r)),.75);tw=1.-pow(1.-clamp(tw,0.,1.),vec3(1.35));r=mix(r,tw,a.b*ty*teeth);
float wh=smoothstep(.25,.55,lum(c))*(1.-smoothstep(.12,.3,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b))));
r=mix(r,1.-pow(1.-clamp(mix(r,vec3(lum(r)),.4),0.,1.),vec3(1.5)),b.r*wh*eyeB);r+=(r-.35)*b.r*eyeB*.12;
r+=(c-lw)*b.r*eyeD*.9;
o=vec4(clamp(r,0.,1.),src.a);}`;

/** Makeup blend. m3: iris, contour, highlight · m4: blush, brow, line · m5: shadow, shadow deep · m1.g lips */
export const MAKEUP_FS = LUM + `uniform sampler2D s,soft,m1,m2,m3,m4,m5,m6;uniform vec3 lipC,blushC,browC,shC,shD,irisC;uniform float lip,gloss,blush,brow,shadow,line,iris,contour,glow,lipL,lash,lens;
vec3 softl(vec3 b,vec3 l){return mix(2.*b*l+b*b*(1.-2.*l),sqrt(b)*(2.*l-1.)+2.*b*(1.-l),step(.5,l));}
void main(){vec4 src=texture(s,uv);vec3 r=src.rgb;vec4 a=texture(m1,uv),b=texture(m2,uv),c=texture(m3,uv),d=texture(m4,uv),e=texture(m5,uv);float open=1.-b.r;
r=mix(r,r*vec3(.74,.62,.55),c.g*contour*.85*a.r);
float sk=.35+.65*a.r;
r=mix(r,mix(softl(r,blushC),blushC*(.5+.75*lum(r)),.75),min(1.,d.r*blush*1.15)*sk);
r=mix(r,mix(r*mix(vec3(1),shC,.8),shC*(.3+lum(r)),.6),e.r*shadow*.95*open);r=mix(r,r*mix(vec3(1),shD,.85),e.g*shadow*.85*open);
r=mix(r,mix(r*browC*1.7,browC,.35),d.g*brow*(.4+.6*smoothstep(.75,.25,lum(r))));
/* lips: recolour at the lip's own light level so creases survive, then gloss from its highlights */
float l=lum(r),ref=max(lipL,.12);vec3 lc=lipC*clamp(pow(l/ref,.7),.4,1.08);lc=mix(lc,vec3(1),smoothstep(1.7,2.8,l/ref)*.35);
r=mix(r,lc,a.g*lip*.82);float gl=smoothstep(ref*1.3,ref*2.1,l);r+=a.g*lip*gloss*gl*.32*(1.-r);
r=1.-(1.-r)*(1.-vec3(1.,.95,.88)*c.b*glow*.38*sk);
float il=lum(src.rgb);r=mix(r,mix(softl(r,irisC),irisC*(.25+min(il,mix(1.,.34,lens))*1.9),mix(.6,.8,lens)),c.r*iris*smoothstep(.04,.16,il)*(1.-smoothstep(mix(.6,.84,lens),mix(.8,.96,lens),il)));
r=mix(r,vec3(.055,.035,.035),max(d.b*line,texture(m6,uv).r*lash));
o=vec4(clamp(r,0.,1.),src.a);}`;

/** Inverse warp from a list of local moves plus a painted displacement field. */
export const WARP = `uniform sampler2D s,list,field;uniform float n,asp,hasField;void main(){vec2 p=vec2(uv.x*asp,uv.y),q=p;
if(hasField>.5){vec2 f=texture(field,uv).rg;q-=f;p=q;}
int k=int(n);vec2 acc=vec2(0);for(int i=0;i<k;i++){vec4 a=texelFetch(list,ivec2(0,i),0),b=texelFetch(list,ivec2(1,i),0);vec2 r=texelFetch(list,ivec2(2,i),0).xy;
vec2 d=p-a.xy;vec2 l=vec2(d.x*r.x+d.y*r.y,-d.x*r.y+d.y*r.x);float t=dot(l/a.zw,l/a.zw);if(t>=1.)continue;float w=(1.-t)*(1.-t);
vec2 m=l*b.zw+b.xy;acc+=w*vec2(m.x*r.x-m.y*r.y,m.x*r.y+m.y*r.x);}
q-=acc;o=texture(s,clamp(vec2(q.x/asp,q.y),0.,1.));}`;

/** Edge-aware upsampling of the low-res person mask against the photo. */
export const MATTE = LUM + `uniform sampler2D s,m;uniform vec2 px;void main(){vec3 c=texture(s,uv).rgb;float a=0.,w=0.;
for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){vec2 u=uv+vec2(x,y)*px;vec3 e=texture(s,u).rgb-c;float g=exp(-dot(e,e)*90.-float(x*x+y*y)*.045);a+=texture(m,u).r*g;w+=g;}
a/=w;o=vec4(vec3(smoothstep(.22,.82,a)),1.);}`;

/** Lens blur on a golden-angle disc; foreground pixels are kept out of the blurred background. */
export const BOKEH = LUM + `uniform sampler2D s,m;uniform float r,shape,asp;void main(){vec4 c=texture(s,uv);float fg=texture(m,uv).r;vec3 a=vec3(0);float w=0.;
for(int i=0;i<96;i++){float f=float(i)+.5,t=f*2.39996,q=sqrt(f/96.);vec2 d=vec2(cos(t),sin(t))*q;
if(shape>.5&&shape<1.5){float an=atan(d.y,d.x);d*=.82+.18*cos(an*6.);}else if(shape>1.5){float an=atan(d.x,-d.y);d=vec2(16.*pow(sin(an),3.),-(13.*cos(an)-5.*cos(2.*an)-2.*cos(3.*an)-cos(4.*an)))/17.*q;}
vec2 u=uv+vec2(d.x/asp,d.y)*r;vec3 e=texture(s,u).rgb;float k=(1.-texture(m,u).r*.985)*(.35+pow(lum(e),4.)*7.);a+=e*k;w+=k;}
o=vec4(mix(a/w,c.rgb,smoothstep(.1,.9,fg)),c.a);}`;

/** All colour work in one pass. guide = edge-aware smoothed picture used for local tone. */
export const COLOR_FS = LUM + HSV + HASH + `uniform sampler2D s,guide,soft,curve;uniform sampler3D lut;uniform vec2 size;uniform float hsl[24];
uniform float exposure,brilliance,contrast,highlights,shadows,whites,blacks,temp,tint,vibrance,saturation,clarity,sharpen,dehaze,fade,grain,vignette,lutAmt,lutOn,hslOn,curveOn;
void main(){vec4 src=texture(s,uv);vec3 c=src.rgb;vec3 gd=texture(guide,uv).rgb,sf=texture(soft,uv).rgb;float L=lum(gd);
c+=(c-sf)*sharpen*1.6;
float det=lum(c)-L;c+=det*clarity*.9*(1.-abs(2.*L-1.)*.6);
float ev=exposure*1.5+shadows*1.1*pow(1.-L,3.)*smoothstep(0.,.06,L+.03)+brilliance*(.75*pow(1.-L,2.)-.35*pow(L,3.));
c*=exp2(ev);
if(highlights!=0.){float h=smoothstep(.45,1.,L);c=highlights<0.?mix(c,c*(1.+highlights*.38)+max(0.,-highlights)*.02,h):mix(c,1.-(1.-c)*(1.-highlights*.5),h);}
if(dehaze!=0.){float mn=min(gd.r,min(gd.g,gd.b));float t=1.-dehaze*.55*mn;c=(c-.92)/max(t,.3)+.92;c=mix(vec3(lum(c)),c,1.+dehaze*.12);}
c*=vec3(1.+temp*.16+tint*.05,1.-tint*.10,1.-temp*.18+tint*.05);
c=(c-(-blacks*.09))/(1.-(-blacks*.09)-whites*.12);
/* roll highlights off instead of clipping them */
c=mix(c,1.-exp(-(c-.8)/.2)*.2,step(.8,c));c=max(c,0.);
if(contrast!=0.){vec3 k=clamp(c,0.,1.);vec3 sc=k*k*(3.-2.*k);c=contrast>0.?mix(c,sc,contrast*.85):mix(c,.5+(c-.5)*.55,-contrast);}
float l=lum(c),mx=max(c.r,max(c.g,c.b)),mi=min(c.r,min(c.g,c.b)),sat=(mx-mi)/(mx+1e-4);
float skinny=smoothstep(.0,.25,c.r-c.b)*smoothstep(.0,.1,c.g-c.b);
c=mix(vec3(l),c,1.+saturation+vibrance*(1.-sat)*(1.-.5*skinny*step(0.,vibrance)));c=clamp(c,0.,1.);
if(hslOn>.5){vec3 h=rgb2hsl(c);float ch[8]=float[8](0.,.083,.167,.333,.5,.625,.75,.875);vec3 a=vec3(0);float ws=0.;for(int i=0;i<8;i++){float d=abs(h.x-ch[i]);d=min(d,1.-d);float w=exp(-d*d*260.);a+=w*vec3(hsl[i*3],hsl[i*3+1],hsl[i*3+2]);ws+=w;}
a/=ws+1e-4;float g=smoothstep(.02,.2,h.y);h.x=fract(h.x+a.x*.085*g);h.y=clamp(h.y*(1.+a.y),0.,1.);h.z=clamp(h.z+a.z*.25*g*h.y,0.,1.);c=hsl2rgb(h);}
if(curveOn>.5){vec3 k=c*(255./256.)+.5/256.;c=vec3(texture(curve,vec2(k.r,.5)).a,texture(curve,vec2(k.g,.5)).a,texture(curve,vec2(k.b,.5)).a);k=c*(255./256.)+.5/256.;c=vec3(texture(curve,vec2(k.r,.5)).r,texture(curve,vec2(k.g,.5)).g,texture(curve,vec2(k.b,.5)).b);}
if(lutOn>.5)c=mix(c,texture(lut,c*(32./33.)+.5/33.).rgb,lutAmt);
c=mix(c,c*.78+.12,fade);
if(vignette!=0.){vec2 d=(uv-.5)*2.;float v=smoothstep(.35,1.7,dot(d,d));c=vignette>0.?c*(1.-v*vignette*.85):mix(c,vec3(1),v*-vignette*.7);}
if(grain>0.){float sc=max(size.x,size.y)/1400.;vec2 gp=uv*size/max(sc,1.);float n=noise(gp*.9)+hash(floor(gp))*.6-.8;c+=n*grain*.22*(1.-abs(2.*lum(c)-1.)*.5);}
/* dither so gradients stay smooth in 8 bits */
c+=(hash(uv*size)-.5)/255.;o=vec4(clamp(c,0.,1.),src.a);}`;

/** One-tap light effects. */
export const EFFECT = LUM + HASH + `uniform sampler2D s,glow;uniform float mode,k,asp;uniform vec2 size;
vec3 scr(vec3 a,vec3 b){return 1.-(1.-a)*(1.-clamp(b,0.,1.));}
void main(){vec4 src=texture(s,uv);vec3 c=src.rgb,g=texture(glow,uv).rgb;vec2 p=vec2(uv.x*asp,uv.y);int m=int(mode+.5);
if(m==1){c=mix(c,scr(c,g*.55),k);c=mix(c,mix(c,g,.18),k);}
else if(m==2){float h=smoothstep(.45,.95,lum(g));c=scr(c,vec3(1.,.32,.12)*h*k*.6);}
else if(m==3){vec2 d=(uv-.5)*k*.03;c=vec3(texture(s,uv+d).r,c.g,texture(s,uv-d).b);}
else if(m==4){float a=smoothstep(.75,.0,length((p-vec2(asp,.1))*vec2(1.,.6)));float b=smoothstep(.5,.0,length((p-vec2(0.,.95))*vec2(1.2,.8)));c=scr(c,(vec3(1.,.45,.12)*a+vec3(1.,.72,.3)*b*.6)*k);}
else if(m==5){float a=smoothstep(.8,.0,length(p-vec2(0.,.0)));float b=smoothstep(.8,.0,length(p-vec2(asp,1.)));c=scr(c,(vec3(.45,.3,1.)*a+vec3(.05,.65,.75)*b)*k*.75);}
else if(m==6){float a=0.;for(int i=0;i<3;i++){float z=6.+float(i)*5.;vec2 q=p*z,id=floor(q);float h=hash(id+float(i)*17.);vec2 f=fract(q)-.5-(vec2(hash(id+3.),hash(id+9.))-.5)*.5;float r=.12+.2*hash(id+5.);a+=step(.72,h)*smoothstep(r,r*.82,length(f))*(.35+.65*smoothstep(r*.5,r,length(f)))*(h-.6);}
c=scr(c,vec3(1.,.83,.6)*a*k*1.1*smoothstep(.1,.75,abs(uv.x-.5)*1.3+abs(uv.y-.45)*.9));}
else if(m==7){vec3 st=vec3(0);for(int i=-14;i<=14;i++){if(i==0)continue;float f=float(i)/14.;float w=1.-abs(f);vec2 d=vec2(f*.06);d.x/=asp;vec3 a=texture(s,uv+d).rgb,b=texture(s,uv+vec2(d.x,-d.y)).rgb;st+=w*(a*smoothstep(.86,1.,lum(a))+b*smoothstep(.86,1.,lum(b)));}c=scr(c,st*k*.16);}
else if(m==8){float y=floor(uv.y*240.);float j=(hash(vec2(y,3.))-.5)*.004*k;vec3 v=vec3(texture(s,uv+vec2(j+.004*k,0)).r,texture(s,uv+vec2(j,0)).g,texture(s,uv+vec2(j-.005*k,0)).b);v=v*(.93+.07*sin(uv.y*size.y/max(size.y/480.,1.)*3.14159));v=mix(v,v*.9+vec3(.03,.02,.07),k);c=v+(hash(floor(uv*vec2(480.*asp,480.)))-.5)*.09*k;}
o=vec4(clamp(c,0.,1.),src.a);}`;

/** Straighten + perspective, sampled in centred, aspect-true coordinates. */
export const TRANSFORM = `uniform sampler2D s;uniform float asp,ang,ph,pv,zoom,outAsp;uniform vec2 flip;void main(){vec2 p=(uv-.5)*vec2(asp,1.)/zoom;float w=1.+p.x*ph+p.y*pv;p/=w;float c=cos(ang),n=sin(ang);p=vec2(p.x*c+p.y*n,-p.x*n+p.y*c)*flip;o=texture(s,clamp(p/vec2(asp,1.)+.5,0.,1.));}`;

/** On-camera flash look: the subject is lit flat and bright, the room falls away, a hard shadow lands behind. m = person matte. */
export const FLASH = LUM + HASH + `uniform sampler2D s,m,low;uniform float k,look,snow,seed,asp,hasM;uniform vec2 ctr,size;
float flakes(vec2 p,float z,float dens,float rad,float sf,float sd){vec2 q=p*z,id=floor(q);float a=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=id+vec2(x,y);float h=hash(c+sd);if(h>dens)continue;vec2 o=vec2(hash(c+sd+7.1),hash(c+sd+13.7));float r=rad*(.45+.75*hash(c+sd+3.3));vec2 d=q-c-o;d=vec2(d.x+d.y*.18,d.y*.86);a+=smoothstep(r,r*(1.-sf),length(d))*(.55+.45*hash(c+sd+21.));}return min(a,1.);}
void main(){vec4 src=texture(s,uv);vec3 c=src.rgb;vec3 lw=texture(low,uv).rgb;vec2 p=vec2(uv.x*asp,uv.y),d=p-ctr;float r=length(d);int L=int(look+.5);
float mt=hasM>.5?texture(m,uv).r:0.;mt=hasM>.5?smoothstep(.4,.92,mt):mt;mt=max(mt,(1.-hasM)*smoothstep(1.,.15,r));
float dark=L==0?.95:L==1?2.1:L==2?1.15:1.9;vec3 amb=L==0?vec3(.96,1.,1.06):L==1?vec3(1.03,.95,.98):L==2?vec3(1.04,1.02,.9):vec3(.8,.93,1.2);
vec3 bg=c*amb*exp2(-dark*(.55+.6*smoothstep(.1,1.,r)));
if(hasM>.5){float sh=0.;for(int i=0;i<6;i++){float a=float(i)*1.047;sh+=texture(m,uv+vec2((.016+cos(a)*.0025)/asp,-.010+sin(a)*.0025)).r;}sh=clamp(sh/6.-mt,0.,1.);bg*=1.-.6*sh;}
float f=1.06-.32*smoothstep(.12,.85,r);
vec3 fl=c*mix(1.,.6/clamp(lum(lw),.26,.95),.34);fl=1.-exp(-fl*fl*.55-fl*1.62*f);
fl=mix(fl,fl*fl*(3.-2.*fl),.32);float sp=smoothstep(.6,.95,lum(c));fl+=(1.-fl)*sp*.3;
vec3 tint=L==0?vec3(.985,1.,1.035):L==1?vec3(1.015,.995,.99):L==2?vec3(1.02,1.005,.965):vec3(.97,1.,1.05);fl*=tint;
fl=mix(vec3(lum(fl)),fl,L==2?.96:1.12);
vec3 x=mix(bg,fl,mt);
if(L==2){x=x*.9+vec3(.055,.045,.04);x=mix(x,x*vec3(1.02,1.01,.95),smoothstep(.4,1.,lum(x)));}
x*=1.-.42*smoothstep(.45,1.25,r);x=mix(c,x,k);
if(snow>0.){float far=0.;far=max(far,flakes(p+seed,34.,.30*snow+.05,.16,.7,3.)*.6);far=max(far,flakes(p+seed*1.7,19.,.26*snow+.04,.17,.6,11.)*.8);x+=(1.-x)*far*(1.-mt)*.9;
float nr=flakes(p+seed*.6,8.5,.20*snow+.02,.17,.75,29.)*.85;nr=max(nr,flakes(p+seed*2.3,3.6,.13*snow,.2,.95,41.)*.5);float cl=hasM>.5?smoothstep(.05,.22,r):1.;x+=(1.-x)*nr*mix(1.,.25+.75*cl,mt);}
float g=(L==2?.075:.05)*k;x+=(noise(uv*size/max(max(size.x,size.y)/1500.,1.))+hash(floor(uv*size/max(max(size.x,size.y)/1500.,1.)))*.7-.85)*g;
o=vec4(clamp(x,0.,1.),src.a);}`;

/** Edge-preserving paint smoothing: each pixel takes the calmest of four neighbouring windows. */
export const KUWAHARA = `uniform sampler2D s;uniform float r,asp;void main(){vec3 best=vec3(0);float bv=1e9;vec3 sum=vec3(0);float ws=0.;
for(int q=0;q<8;q++){float a0=float(q)*.785398;vec3 m=vec3(0),m2=vec3(0);float n=0.;for(int i=0;i<4;i++)for(int j=-1;j<=1;j++){float a=a0+float(j)*.3;float d=(float(i)+.6)/4.*r;vec3 c=texture(s,uv+vec2(cos(a)/asp,sin(a))*d).rgb;m+=c;m2+=c*c;n+=1.;}
m/=n;m2=abs(m2/n-m*m);float v=m2.r+m2.g+m2.b;float w=1./(1e-5+pow(v*260.,3.));sum+=m*w;ws+=w;}
o=vec4(sum/ws,texture(s,uv).a);}`;

/** Drawing and painting styles built on the smoothed picture. s0 = photo, q = smoothed, soft/wide = blurs of the photo. */
export const ART = LUM + HSV + HASH + `uniform sampler2D s0,q,soft,wide;uniform float mode,k,det,asp;uniform vec2 size;
void main(){vec4 src=texture(s0,uv);vec3 c=src.rgb,t=texture(q,uv).rgb;float ls=lum(texture(soft,uv).rgb),lw=lum(texture(wide,uv).rgb);vec2 p=vec2(uv.x*asp,uv.y);int M=int(mode+.5);if(M==1||M==6)t=min(t*mix(1.,.68/max(lw,.3),.55*smoothstep(.2,.4,lw)),1.);vec3 r=t;
float e=ls-lw*.985;float ln=1.-smoothstep(-.055+.045*det,.0,e+.004);
if(M==1){vec3 h=rgb2hsl(clamp(t,0.,1.));float l=h.z*6.;float f=fract(l);h.z=mix(h.z,(floor(l)+smoothstep(.3,.7,f))/6.,.6);h.y=min(1.,h.y*1.22+.02);r=hsl2rgb(h);r=mix(r,1.-pow(1.-r,vec3(1.22)),.7);r=mix(r,vec3(.16,.09,.1),ln*.86);}
else if(M==2){vec2 px=vec2(1.6/size.y/asp*1.,1.6/size.y)*max(1.,size.y/1100.);float gx=lum(texture(q,uv+vec2(px.x,0)).rgb)-lum(texture(q,uv-vec2(px.x,0)).rgb),gy=lum(texture(q,uv+vec2(0,px.y)).rgb)-lum(texture(q,uv-vec2(0,px.y)).rgb);float an=atan(gy,gx)+1.57;vec2 dr=vec2(cos(an),sin(an));float br=noise(vec2(dot(p,dr)*60.,dot(p,vec2(-dr.y,dr.x))*420.));r=mix(vec3(lum(t)),t,1.25);r=r*(.93+.14*br)+(gx+gy)*.55;r=mix(r,r*r*(3.-2.*r),.25);}
else if(M==3){vec2 w=vec2(noise(p*26.),noise(p*26.+9.))-.5;vec3 a=texture(q,uv+w*.012).rgb;float pg=noise(p*330.)*.6+noise(p*140.)*.4;float ed=abs(lum(a)-lw);r=mix(vec3(lum(a)),a,1.2);r=1.-pow(1.-clamp(r,0.,1.),vec3(1.5));r*=1.-smoothstep(.03,.2,ed)*.16;r*=.92+.13*pg;r+=(1.-r)*smoothstep(.35,.8,noise(p*5.+3.))*.12;float b=min(min(uv.x*asp,(1.-uv.x)*asp),min(uv.y,1.-uv.y))+(noise(p*14.)-.5)*.05+(noise(p*60.)-.5)*.012;r=mix(vec3(.975,.965,.94)*(.95+.07*pg),r,smoothstep(.015,.045,b));r=mix(r,r*vec3(.42,.36,.4),ln*.3*det);}
else if(M==4||M==5){float g=clamp(ls/(lw+.012),0.,1.);g=pow(g,2.6+det*3.);float l=lum(t);float pg=noise(p*420.)*.5+noise(p*200.)*.5;float h1=noise(vec2((p.x+p.y)*38.,(p.x-p.y)*620.)),h2=noise(vec2((p.x-p.y)*38.,(p.x+p.y)*620.));float sh=1.-smoothstep(.42,.75,h1)*smoothstep(.62,.22,l)*.62;sh*=1.-smoothstep(.45,.75,h2)*smoothstep(.36,.08,l)*.6;float v=min(g,1.)*sh*(.9+.12*pg)*mix(1.,.55+.45*smoothstep(.0,.5,l),.6);vec3 pap=vec3(.975,.965,.94);r=mix(vec3(.15,.15,.17),pap,clamp(v,0.,1.));if(M==5){vec3 cc=1.-pow(1.-clamp(mix(vec3(lum(t)),t,1.5),0.,1.),vec3(1.7));r=mix(r,r*cc*1.06,.55+.35*smoothstep(.2,.7,h1));}}
else{vec3 h=rgb2hsl(clamp(t,0.,1.));h.y=min(1.,h.y*1.45);h.z=(floor(h.z*5.)+smoothstep(.3,.7,fract(h.z*5.)))/5.;h.z=clamp(h.z*.92+.1,0.,1.);r=hsl2rgb(h);float n=105.;vec2 g=mat2(.966,-.259,.259,.966)*p*n;float dt=length(fract(g)-.5),l=lum(t);float rad=.62*sqrt(clamp(1.-l*1.75,0.,1.));r=mix(r,r*vec3(.55,.42,.55),1.-smoothstep(rad-.08,rad+.08,dt));r=mix(r,vec3(.07,.06,.09),ln*.95);}
o=vec4(clamp(mix(c,r,k),0.,1.),src.a);}`;

/** Restore pass 1: joint noise removal that keeps edges; colour noise is smoothed harder than light noise. */
export const DENOISE = LUM + `uniform sampler2D s;uniform vec2 px;uniform float k;void main(){vec4 s0=texture(s,uv);vec3 c=s0.rgb;float l=lum(c);vec3 a=vec3(0),b=vec3(0);float w=0.,v=0.;float sg=mix(1100.,55.,sqrt(k));
vec3 ref=vec3(0);float rw=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){float g=exp(-float(x*x+y*y)*mix(.8,.3,k));ref+=texture(s,uv+vec2(x,y)*px).rgb*g;rw+=g;}ref/=rw;
for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){vec3 t=texture(s,uv+vec2(x,y)*px*1.2).rgb;float g=exp(-float(x*x+y*y)*.11);vec3 d=t-ref;float e=dot(d,d);float p=g*exp(-e*sg),q=g*exp(-e*sg*.35);a+=t*p;w+=p;b+=t*q;v+=q;}
a/=w+1e-5;b/=v+1e-5;float la=mix(l,lum(a),min(1.,k*1.15));o=vec4(clamp(b-lum(b)+la,0.,1.)*step(.001,k)+c*step(k,.001),s0.a);}`;
/** Restore pass 2: one Richardson-Lucy step, limited to nearby values so edges do not ring. */
export const RL_RATIO = `uniform sampler2D s,est;void main(){o=vec4(texture(s,uv).rgb/max(texture(est,uv).rgb,.004)*.5,1.);}`;
export const RL_STEP = `uniform sampler2D s,cur,corr;uniform vec2 px;uniform float k;void main(){vec3 c=texture(cur,uv).rgb*clamp(texture(corr,uv).rgb*2.,.6,1.6);vec3 lo=vec3(1),hi=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 t=texture(s,uv+vec2(x,y)*px*1.5).rgb;lo=min(lo,t);hi=max(hi,t);}vec3 m=(hi-lo)*.22*k+.004,s0=texture(s,uv).rgb;float ed=max(hi.r-lo.r,max(hi.g-lo.g,hi.b-lo.b));/* flat areas only hold leftover noise */c=mix(s0,c,smoothstep(.02,.09,ed));o=vec4(clamp(c,max(lo-m,0.),min(hi+m,1.)),texture(s,uv).a);}`;
