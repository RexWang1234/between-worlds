// 《两界》 / River of Light
// Original 18-bar instrumental for the launch cut. All voices synthesized in place.
// clang++ -O3 -std=c++17 tools/launch/score.cpp -o /tmp/two-realms-score
// /tmp/two-realms-score output/launch/score.wav
// Tempo 150. Events in quarter notes. Score written in Dm and transposed up a major third.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <vector>
using namespace std;
constexpr double rate=48000, q=.4, sec=72*q, tau=6.283185307179586;
constexpr int nFrames=int(sec*rate+.5);
double cap(double x){return min(1.,max(0.,x));}
double ler(double a,double b,double x){return a+(b-a)*x;}
double ramp(double a,double b,double x){double y=cap((x-a)/(b-a));return y*y*(3-2*y);}
double gate(double t,double len,double a,double r){return ramp(0,a,t)*ramp(len,len-r,t);}
double sine(double p){return sin(p*tau);}
double hz(double m){return 440*exp2((m+4-69)/12);}
double drive(double x){return tanh(x);}
double db(double x){return pow(10.,x/20);}
uint32_t state=0xC7A95B04u;
double noise(){state^=state<<13;state^=state>>17;state^=state<<5;return double(int32_t(state))/2147483648.;}
double rad(){return noise()*.5+.5;}
struct St {
  double l=0,r=0;
  St operator+(St b)const{return {l+b.l,r+b.r};}
  void operator+=(St b){l+=b.l;r+=b.r;}
  St operator*(double x)const{return {l*x,r*x};}
  St flip()const{return {r,l};}
  St sat(double x)const{return {drive(l*x),drive(r*x)};}
  double peak()const{return max(abs(l),abs(r));}
};
St lr(double pan=0){return {sqrt(1.-pan),sqrt(1.+pan)};}
St mid(double v){return {v,v};}
struct LP {
  double y=0;
  double low(double x,double f){y+=(x-y)*(1-exp(-tau*f/rate));return y;}
  double high(double x,double f){return x-low(x,f);}
};
struct Band {
  LP a,b;
  double band(double x,double lo,double hi){return a.high(b.low(x,hi),lo);}
};
struct StateFilter {
  double i1=0,i2=0;
  double low(double x,double f,double k=1.25){
    double g=tan(3.14159265*f/rate), a=1./(1.+g*(g+k)), b=g*a;
    double v=x-i2, p=a*i1+b*v, y=i2+b*i1+g*b*v;
    i1=2*p-i1;i2=2*y-i2;return y;
  }
};
struct Osc {
  double phase=rad();
  double next(double f){
    double d=f/rate;
    phase+=d;if(phase>=1)phase-=1;
    double v=phase*2.-1.;
    if(phase<d){double t=phase/d-1;v+=t*t;}
    else if(phase>1-d){double t=(phase-1)/d+1;v-=t*t;}
    return v;
  }
};
using Bus=vector<St>;
Bus drum(nFrames),sub(nFrames),bass(nFrames),hook(nFrames),pad(nFrames),fx(nFrames),room(nFrames),echo(nFrames),out(nFrames);
vector<double> duck(nFrames,1.),side(nFrames,1.);
int ix(double t){return int(round(t*rate));}
template<typename F> void play(Bus& b,double beat,double length,double gain,double verb,double ping,F gen){
  int start=ix(beat*q),end=min(nFrames,start+ix(length));
  for(int i=start;i<end;i++){
    double t=(i-start)/rate;
    auto v=gen(t)*gain;
    if(i<0)continue;
    b[i]+=v;
    room[i]+=v*verb;
    echo[i]+=v*ping;
  }
}
void pump(double beat,double amount,double len=.2){
  int start=ix(beat*q);
  for(int i=max(0,start-ix(.005));i<min(nFrames,start+ix(len));i++){
    double t=(i-start)/rate, v=ramp(-.005,.001,t)*ramp(len,.027,t);
    duck[i]=min(duck[i],1.-amount*v);
    side[i]=min(side[i],1.-amount*.38*v);
  }
}

// Plucked string. A displaced bridge changes the pitch of the whole string.
// The pick position creates the comb of missing harmonics; string stiffness
// stretches the upper partials, and the bridge and soundbox ring separately.
void zheng(double beat,double note,double gain,double pan,double bend=0,double verb=.36,double ping=.18,double duration=1.43){
  const double f=hz(note), f0=f*(1.+.0009*noise()),pick=.136+.034*noise();
  constexpr int count=22;
  double phase[count],d[count],v[count],dec[count];
  double hand=.57+rad()*.3, speed=5.26+noise()*.35, skew=rad();
  for(int k=0;k<count;k++){
    double h=k+1, fk=f0*h*sqrt(1.+.000047*h*h);
    d[k]=fk/rate;phase[k]=.01*noise()*h;
    double form=.9+.52*exp(-pow((fk-1700)/650,2))+.32*exp(-pow((fk-3150)/400,2));
    v[k]=sine(pick*h*.5)*form*pow(h,-1.28)*ramp(15800,9700,fk)*ramp(0.,270.,fk);
    dec[k]=exp(-(1.16+.00133*f+.43*h+0.036*h*h)/rate);
  }
  Band a,c;LP l; St stereo=lr(pan);double lasts=0,tail=0;
  play(hook,beat,duration,.253*gain,verb,ping,[&](double t){
    double offset=.18*exp(-t*72)+.112*ramp(.105,.29,t)*sine(speed*t+skew)*hand;
    if(bend!=0)offset+=bend*ramp(.028,.106,t);
    double pitch=exp2(offset/12.),sum=0;
    for(int k=0;k<count;k++){
      phase[k]+=pitch*d[k];sum+=sine(phase[k])*v[k];v[k]*=dec[k];
    }
    double n=noise();
    double nail=.26*a.band(n,1400,8200)*exp(-137*t);
    double wood=.15*c.band(n,210,1180)*exp(-46*t);
    double z=drive(1.24*sum)+wood+nail;
    double body=l.high(z,116);
    tail+=.28*((body-lasts)*.25-tail);lasts=body;
    return stereo*((body+tail)*gate(t,duration,.0008,min(.136,duration*.41)));
  });
}
void sweepZ(double beat,double amp,double pan,int octave=0){
  const int notes[]={50,57,62,65,67};
  for(int i=0;i<5;i++)zheng(beat-(5-i)*.047,notes[i]+12*octave,amp*(.32+.084*i),pan+.05*i,0,.58,.13,.63);
}
void dizi(double beat,double note,double beats,double amp,double pan,double scoop=.58){
  double f=hz(note), p=rad(),len=beats*q+.082,seed=rad();
  double vib=5.74+noise()*.35;
  Band a,b;
  LP mist;
  play(hook,beat,len,.115*amp,.6,.28,[&](double t){
    double v=ramp(.074,.32,t),w=sine(t*vib+seed);
    double x=noise(), breath=a.band(x,1040,6700), grit=b.band(x,5000,10200);
    double tune=-scoop*exp(-33*t)+.19*v*w+.034*sine(t*7.2)+.085*mist.low(x,1320);
    p+=f/rate*exp2(tune/12);
    double lip=gate(t,len,.05,.124);
    double air=.055*breath+.013*w;
    double val=sine(p+.021*lip*sine(p)*w+air)+.215*sine(2*p+.14+air)+.095*sine(3*p+air)+.065*sine(4*p-air);
    val*=.88+.14*sine(5.75*t)+.078*sine(19.3*t+seed);
    return lr(pan)*((val*(.92+.084*w*v)+.32*breath+.038*grit)*lip+.45*breath*exp(-22*t)*ramp(0,.015,t));
  });
}
void bell(double beat,double note,double amp,double pan){
  double f=hz(note);
  play(hook,beat,2.16,.078*amp,.72,.32,[&](double t){
    double v=sine(t*f+.2*exp(-t*9.)*sine(t*f*3.01))+.25*sine(2.002*f*t)*exp(-2*t)+.13*sine(3.991*f*t)*exp(-4*t);
    return lr(pan)*(v*exp(-2.8*t)*gate(t,2.16,.003,.22));
  });
}

// Variable-width unison. mode 0 = glass sequencer, 1 = lead, 2 = strings,
// 3 = rhythmic staccato, 4 = weighty brass, 5 = upper shimmer.
void synth(double beat,int note,double beats,double amp,int mode=1,double pan=0){
  const double f=hz(note),seed=rad();
  double attack[]={.002,.009,.24,.012,.032,.12}, release[]={.17,.086,.46,.072,.25,.36};
  double gain[]={.148,.174,.12,.129,.255,.094},verb[]={.4,.26,.58,.34,.42,.45},ping[]={.35,.17,.06,.12,.045,.28};
  double len=beats*q+release[mode],vib=4.8+.34*noise();
  StateFilter fl,fr;LP al,ar;array<Osc,7> osc;
  double det[]={1.,.9961,1.0032,1.0076,.9923,.9992,1.00083};
  double pos[]={0.,-.56,.56,-.89,.89,-.36,.36};
  Bus& chan=mode==0||mode==1?hook:pad;
  play(chan,beat,len,amp*gain[mode],verb[mode],ping[mode],[&](double t){
    double env=gate(t,len,min(attack[mode],len*.3),release[mode]);
    double pitch=f*(1.+.003*vib*.17*sine(t*vib+seed)*ramp(.07,.25,t)-.013*exp(-t*28));
    St w;
    for(int i=0;i<7;i++){
      double h=pitch*det[i]*(1.+.0008*sine(t*(.54+.129*i)+seed+.37*i));
      if((mode==4||mode==1)&&i>=5)h*=.5;
      double y=osc[i].next(h);
      double amt=i==0?.61:i>=5?.18:.228;
      w+=lr(pos[i])*(y*amt);
    }
    double fc=1000;
    if(mode==1){
      fc=1.96*f+4460*exp(-t*9)+1630*env;
      double phase=osc[0].phase;
      w+=mid((sine(phase*2.+.118*sine(phase*3.))+.26*sine(phase*3.))*.121*exp(-t*9));
      w+=mid(sine(phase-.5+.1*sine(phase*2)*exp(-t*6))*.29);
    } else if(mode==0){
      fc=f*1.7+6400*exp(-t*20);
      env*=.14+.86*exp(-t*10);
      w+=mid(.4*sine(osc[0].phase-.5));
    } else if(mode==2){fc=f*1.8+530+env*(450+300*sine(.82*t+seed));}
    else if(mode==3){fc=f*2+2800*env*exp(-t*12);env*=exp(-t*4);}
    else if(mode==4){fc=f*.9+1570*env*exp(-t*3.5)+290*env;env*=exp(-t*1.7);}
    else{fc=f*1.35+1000*env;}
    w={fl.low(w.l,fc),fr.low(w.r,fc)};
    w={al.high(w.l,mode==4?64:133),ar.high(w.r,mode==4?64:133)};
    auto balance=lr(pan);
    return St{balance.l*w.l,balance.r*w.r}.sat(1.58)*env;
  });
}
void bassnote(double beat,double midi,double dur,double amp,double motion=1,double glide=0){
  double f=hz(midi),len=q*dur+.043,p=0;
  auto pitch=[&](double t){return f*exp2((.58*exp(-t*124)+glide*ramp(len-.128,len-.039,t))/12);};
  play(sub,beat,len,.337*amp,0,0,[&](double t){
    p+=pitch(t)/rate;
    return mid((sine(p)+.185*sine(2*p)+.084*sine(3*p))*gate(t,len,.006,.044)*(.8+.2*exp(-t*13)));
  });
  Osc a,b,c,d;
  StateFilter l,r;LP hL,hR;
  p=0;
  play(bass,beat,len,.193*amp,.077,0,[&](double t){
    double pt=pitch(t); p+=pt/rate;
    double m=motion*(.55+.38*sine(t*3.75-.11)+.26*exp(-t*20));
    double base=-sine(2*p+.14*m*sine(3*p))*.61;
    double core=base+.68*a.next(2*pt)+.33*b.next(1.991*pt);
    double x=drive((core+.64*c.next(2.019*pt))*2.35), y=drive((core+.64*d.next(1.984*pt))*2.35);
    double fc=215+1880*m+1380*exp(-t*11);
    return St{hL.high(l.low(x,fc,1.07),92),hR.high(r.low(y,fc,1.07),92)}*gate(t,len,.004,.044);
  });
}

// Percussion, membrane modes, filtered transients and short noise bursts.
void kick(double beat,double amp=1){
  double body=hz(26);
  Band a,b;
  play(drum,beat,.38,amp*.82,.043,0,[&](double t){
    double p=body*t+2.71*(1-exp(-35*t))+.865*(1-exp(-285*t));
    double thump=sine(p)+.126*sine(2*p)*exp(-t*12);
    double click=(a.band(noise(),2300,10750)*.95+.34*b.band(noise(),670,2600))*exp(-183*t);
    double pulse=.19*sine(154*t+1.23*(1-exp(-241*t)))*exp(-t*34);
    return mid((drive((thump+pulse)*1.56)*exp(-t*9.22)+click)*gate(t,.38,.00057,.075));
  });
  pump(beat,amp*.86);
}
void snare(double beat,double amp=1,double pan=0){
  double f=hz(50)*.937;
  Band a,b,c;
  play(drum,beat,.38,.48*amp,.329,.029,[&](double t){
    double p=f*t+.988*(1-exp(-130*t));
    double shell=1.073*sine(p)*exp(-19*t)+.24*sine(1.65*p)*exp(-29*t)+.22*sine(2.65*p)*exp(-34*t);
    double fizz=a.band(noise(),1200,11330)*(1.17*exp(-t*20)+1.21*exp(-t*88));
    double snap=.95*b.band(noise(),325,2300)*exp(-t*23);
    double cloth=t<.011?.35:t<.022?1.:t<.033?.58:1.04;
    return lr(pan)*(drive(1.28*(shell+fizz*cloth+snap))*gate(t,.38,.0004,.083));
  });
  play(drum,beat+.021,.18,.168*amp,.33,.088,[&](double t){
    double clap=t<.009?1.:t<.012?.21:t<.022?.85:t<.025?.12:1.;
    auto y=c.band(noise(),590,5420);
    return lr(-.35)*(clap*y*exp(-t*23)*gate(t,.18,.0005,.05));
  });
}
void hat(double beat,double amp=.65,double pan=.28,double len=.09){
  Band a,b;double f=3700+noise()*290;
  play(drum,beat,len,.193*amp,.14,0,[&](double t){
    double stick=sine(f*t+.33*sine(f*t*1.715))*.13*exp(-t*92);
    double body=.45*sine(f*2.32*t+.84*sine(f*1.38*t))+.9*noise();
    double ring=a.band(body,6930,16800)+.29*b.band(noise(),2800,12100);
    return lr(pan)*((ring+stick)*gate(t,len,.00045,len*.23)*exp(-t*4.56/len));
  });
}
void taiko(double beat,double amp,double pitch=1,double pan=-.24){
  double f=hz(38)*pitch;
  Band a,b,c;
  play(drum,beat,.73,amp*.446,.52,.028,[&](double t){
    double p=f*t+.903*(1.-exp(-56*t));
    double body=(sine(p)*.72*exp(-t*7.75)+sine(p*1.52)*.39*exp(-t*10.2)+sine(p*2.03)*.25*exp(-t*8.9)
           +sine(p*2.29)*.15*exp(-t*9.33)+sine(p*3.47)*.19*exp(-t*23));
    double stick=a.band(noise(),780,5960)*.8*exp(-86*t)+b.band(noise(),170,1850)*1.1*exp(-47*t);
    double rattle=c.band(noise(),158,650)*.34*exp(-t*11);
    return lr(pan)*(drive((body+stick+rattle)*1.66)*gate(t,.73,.0007,.094));
  });
}
void crash(double beat,double amp=1,double len=1.36,double pan=.4){
  Band a,b,c,d;
  play(fx,beat,len,.151*amp,.42,0,[&](double t){
    double air=a.band(noise(),3900,14100);
    double gong=b.band(noise(),640,6500)*.59*exp(-19*t);
    double shimmer=c.band(noise(),3550,13300);
    double fizz=d.band(noise(),2300,13000)*.66;
    return (lr(pan)*(air+gong)+lr(-pan)*shimmer+mid(fizz))*(exp(-t*3.85/len)*gate(t,len,.001,len*.12));
  });
}
void rise(double end,double length,double amp=1){
  double len=q*length,ph=0;
  Band a,b;StateFilter c,d;
  play(fx,end-length,len,.315*amp,.08,.022,[&](double t){
    double u=t/len,grow=pow(u,1.92),fc=190.+9800*pow(u,3.9);
    ph+=hz(62)*pow(2.,1.997*u)/rate;
    double ring=sine(ph)*.106+.065*sine(ph*1.009);
    double l=c.low(a.band(noise(),445.,11800),fc,.7),r=d.low(b.band(noise(),445.,11800),fc,.79);
    return St{l+ring,r+ring}*(grow*gate(t,len,.023,.054));
  });
}
void boom(double beat,double amp=1,double len=1.84){
  Band a,b;LP c; double f=hz(26);
  play(fx,beat,len,.463*amp,.28,0,[&](double t){
    double p=f*t+1.86*(1.-exp(-29*t))+.533*(1.-exp(-7*t));
    double weight=sine(p)*.94+sine(p*2)*.17;
    double grain=c.low(noise(),137)*.95;
    double sand=a.band(noise(),234,7400)*1.34*exp(-36*t);
    double breath=b.band(noise(),270,850)*1.1*exp(-8*t);
    return mid(drive(weight+grain+breath+sand)*exp(-t*4./len)*gate(t,len,.001,.08));
  });
}
void gong(double beat,double amp=1){
  // Large resonant metal hit tuned to the tonal centre.
  constexpr int n=12;
  double ratios[n]={1.,1.004,1.502,2.009,2.28,2.976,3.001,4.022,4.93,5.916,7.08,12.08};
  double vols[n]={1.,.5,.34,.42,.22,.23,.23,.15,.09,.18,.12,.06},freq=hz(38);
  St pos[n]; double u[n]={};
  for(auto& p:pos)p=lr(noise()*.68);
  play(fx,beat,2.74,.209*amp,.65,.058,[&](double t){
    St y;
    for(int k=0;k<n;k++){
      u[k]+=freq*ratios[k]*(1-.075*exp(-10*t))/rate;
      y+=pos[k]*(sine(u[k])*vols[k]*exp(-t*(1.35+.165*k)));
    }
    return y*(gate(t,2.74,.042,.38));
  });
}

// Eight-line feedback delay network with a normalized Walsh-Hadamard
// scattering matrix. The plucked theme also gets dotted-eighth echoes.
void hall(){
  int length[]={1801,2089,2399,2591,2861,3259,3559,4013};
  vector<double> taps[8];
  LP damp[8],cut[8],el,er;
  for(int k=0;k<8;k++)taps[k].resize(length[k],0);
  for(int i=0;i<nFrames;i++){
    if(i>=ix(.3)){
      St d=echo[i-ix(.3)].flip();
      d={el.low(d.l,4400),er.low(d.r,4400)};
      echo[i]+=d*.375;
      out[i]+=d;
      room[i]+=d*.52;
    }
    if(i<ix(.019))continue;
    St x=room[i-ix(.019)];
    double u[8];
    for(int k=0;k<8;k++){
      u[k]=cut[k].high(damp[k].low(taps[k][i%length[k]],6400),122);
    }
    out[i]+=St{u[0]-u[2]+u[5]+u[6],u[1]+u[3]-u[4]+u[7]}*.28;
    for(int idx=1;idx<8;idx*=2)
      for(int a=0;a<8;a+=idx*2)
        for(int b=a;b<a+idx;b++){
          double v=u[b];u[b]=v+u[b+idx];u[b+idx]=v-u[b+idx];
        }
    for(int k=0;k<8;k++){
      double send=((k%2)?x.l:x.r)*(k%3 ? .48 : -.52);
      taps[k][i%length[k]]=send+u[k]*.291;
    }
  }
}

constexpr int D=62,F=65,G=67,A=69,C=72;
struct Note{double t; int k; double dur; double strength=1.;};
const Note hookA[]={{0,A,.67,1.05},{.75,C,.22,.8},{1,D+12,.67,1.14},{1.75,A,.48,.84},
  {2.5,G,.74,.95},{3.5,F,.21,.69},{3.75,G,.22,.79},{4,A,.62,1.12},{4.75,C,.2,.84},
  {5,A,.54,.92},{5.75,F,.46,.94},{6.5,D,.94,1.06},{7.5,A-12,.23,.62},{7.75,C-12,.2,.74}};
const Note hookB[]={{0,D,.46},{.5,F,.23,.69},{.75,G,.22,.86},{1,A,.64,1.06},{1.75,C,.66},
  {2.5,A,.5,.89},{3.25,G,.52,.8},{4,C,.6},{4.75,D+12,.22,.9},{5,C,.66,.95},
  {5.75,G,.57,.91},{6.5,A,1.25}};
const int roots[]={26,34,26,24,26,34,33,24,26,24,26,26,34,24,26,24,26,26};
const int chords[][5]={
  {50,57,65,69,72}, // F#m7
  {46,53,62,65,69}, // Dmaj7
  {41,48,57,60,67}, // Aadd9
  {48,55,60,64,67}  // E
};
int harmony(int bar){
  int r=roots[bar];return r==26?0:r==34?1:r==33?2:3;
}
void chordsAt(int bar,double len,double vol,int mode){
  auto notes=chords[harmony(bar)];
  for(int i=0;i<5;i++){
    int n=notes[i];
    if(mode==4)n-=12;
    if(mode==5)n+=12;
    double gain[]={1.,.8,.77,.74,.63};
    double pos[]={-.1,.3,-.52,.48,-.37};
    synth(4*bar+.011*i,n,len,gain[i]*vol,mode,pos[i]);
  }
}
void ostinato(int bar,double amp){
  const int* chord=chords[harmony(bar)];
  int notes[]={0,1,2,1,4,2,1,2};
  for(int i=0;i<8;i++){
    double t=4*bar+i*.5;
    synth(t,chord[notes[i]],.355,amp*(i%2?.66:1.),3,(i%2?.32:-.24));
    if(i==0||i==3||i==6)synth(t,chord[0]-12,.38,.86*amp,3,-.3);
  }
}
void groove(int bar,int flavor){
  double t=4*bar;
  int n=roots[bar];
  // A different bass rhythm drives each pair of bars.
  bool brisk=flavor==1||flavor==3;
  bool odd=bar%2;
  kick(t);kick(t+1.5,.94);
  if(brisk){kick(t+2.75,.83);kick(t+3.5,.86);}
  else{kick(t+2.5,.9);if(odd)kick(t+3.75,.74);}
  snare(t+1.014,.97);snare(t+3.012,1.02);
  if(odd && !brisk)snare(t+2.265,.29,.31);
  for(int i=0;i<8;i++){
    hat(t+i*.5+.008*noise(),i%2?.87:.52,i%2?.29:-.2,i%2?.237:.079);
    if(i==0||i==4||brisk||odd)hat(t+i*.5+.265,.33+.13*rad(),-.44,.064);
  }
  if(brisk){
    bassnote(t,n,.665,.91,1);
    bassnote(t+.75,n+12,.46,.72,1.);
    bassnote(t+1.47,n,.83,.99,1.15);
    bassnote(t+2.47,n,.439,.85,.86);
    bassnote(t+3.19,n,.315,.81,.82);
    bassnote(t+3.53,n+12,.41,.7,1.36,-12);
  }else{
    bassnote(t,n,1.22,1.,.84);
    bassnote(t+1.5,n,.68,.99,1.1);
    bassnote(t+2.45,n,.82,.96,.9);
    bassnote(t+3.43,n+12,.48,.69,1.2,odd?-12:0);
  }
  if(flavor>=2){
    taiko(t+.014,.62,.752,.16);
    taiko(t+1.752,.57,1.11,-.33);
    taiko(t+3.5,.54,1.01,.29);
  }
}

// A dry forecourt, two echoing side drums and the clustered fifths of low
// strings. Keep their transients distinct from the programmed backbeat.
void phrase(){
  for(int b:{4,5,6,7,8,9,11,12,13,14}){
    double t=4*b;
    int root=roots[b];
    for(int i:{0,3,5}){
      if(i==5 && b%2)continue;
      double len=i? .395:.64;
      double v=i?.72:1.;
      synth(t+i*.5+.023,root+12,len,v*.73,4,-.39);
      synth(t+i*.5+.032,root+19,len,v*.64,4,.45);
    }
    taiko(t+1.03,.68,1.86,-.52);
    taiko(t+3.03,.74,1.83,.55);
    if(b==6 || b==8 || b==11 || b==13){
      taiko(t+2.28,.45,1.46,-.6);
      taiko(t+2.528,.55,1.22,.37);
    }
    if(b==5||b==9||b==12){
      taiko(t+3.485,.45,1.53,.57);
      taiko(t+3.655,.53,1.28,.32);
      taiko(t+3.818,.61,1.02,-.28);
    }
  }
}
void compose(){
  // Dawn over the bridge. One picked phrase, answered by breath.
  gong(0,.57);boom(0,.47,1.45);taiko(0,.65,.68,.24);
  chordsAt(0,4,.55,2);chordsAt(1,3.92,.6,2);
  synth(-.14,38,4.89,.71,2,.07);
  for(int i=0;i<4;i++){
    int notes[]={50,57,62,65};
    zheng(i*.034,notes[i],.55+.07*i,-.42+.12*i,0,.46,.22);
  }
  for(auto n:hookA)if(n.t<7.5){
    bool bend=n.t==2.5;
    int note=bend?n.k-2:n.k;
    zheng(n.t+.13*exp(-n.t*8)+.011*noise(),note,.95*n.strength,-.14+.13*noise(),bend?2:0,.49,.22);
  }
  dizi(.958,74,1.4,.87,.26,1.56);dizi(2.44,79,1.36,.78,.21);
  dizi(3.96,81,1.13,1.,.19,1.81);dizi(5.04,77,.64,.73,.23);
  dizi(5.73,79,.55,.81,.23);dizi(6.44,74,1.31,1.18,.24);
  zheng(4,46,.91,.31,0,.5,.17);
  taiko(3.56,.43,1.28,.37);taiko(4,.68,.88,.1);
  bell(1.005,D+24,.64,.49);bell(4,A+12,.52,-.55);
  rise(7.96,2.7,.69);
  for(int i=0;i<8;i++){
    int arp[]={50,57,62,65,67,69,72,74};
    double b=7.04+i*.121;
    if(i<5)zheng(b,arp[i],.32+.055*i,-.51+.125*i,0,.31,.22,.53);
    else synth(b,arp[i],.12,.88,0,-.51+.125*i);
  }
  // Match cut to the same cell in a different register and material.
  for(int bar:{2,3}){
    chordsAt(bar,bar==2?4:3.12,.82,2);
    int root=roots[bar];
    bassnote(bar*4,root,2.32,.67,.26);
    bassnote(bar*4+2.46,root,bar==2?1.4:.57,.68,.56);
  }
  for(auto n:hookA)if(n.t<7){
    synth(8+n.t,n.k,n.dur,.98*n.strength,0,.06);
    synth(8+n.t+.014,n.k-12,n.dur,.61*n.strength,1,-.05);
    if(n.dur>.5)bell(8+n.t+.018,n.k,.76,-.5);
  }
  for(int i=0;i<15;i++)hat(8+i*.5,.24+.017*i,i%2?.44:-.35,.124);
  kick(8,.76);kick(9.54,.64);snare(10,.65);taiko(11.57,.48,1.3,-.36);
  kick(12,.84);kick(13.5,.65);snare(14,.69);
  for(int i=0;i<5;i++)snare(14.52+i*.124,.22+i*.12,ler(-.55,.46,i*.25));
  rise(15.54,4.33,.81);
  sweepZ(16,.72,-.27);
  // Rooftops. Metered drum break and two bars of the answering phrase.
  for(int bar=4;bar<10;bar++){
    bool more=bar>=8;
    groove(bar,more?1:0);ostinato(bar,more?.88:.74);
    chordsAt(bar,bar==9?2.94:3.8,.71,2);
    chordsAt(bar,bar%2==0?1.34:.63,.71,4);
    if(bar%2==0)crash(bar*4,.87);
  }
  for(auto n:hookA){
    synth(16+n.t,n.k,n.dur,.91*n.strength,1);
    zheng(16+n.t+.007,n.k,.79*n.strength,-.18,0,.24,.15,.69);
    if(n.dur>.49)synth(16+n.t,n.k-12,n.dur,.62*n.strength,1,.22);
  }
  for(auto n:hookB){
    zheng(24+n.t,n.k,.94*n.strength,-.21,0,.3,.13,.86);
    synth(24+n.t+.008,n.k,n.dur,.86*n.strength,1,.11);
    if(n.dur>.44)dizi(24+n.t,n.k+12,n.dur+.15,.79,.34,.82);
  }
  taiko(30.51,.76,1.31,-.3);taiko(31.31,.76,1.05,.2);taiko(31.7,.69,.84,.33);
  rise(31.99,2.5,.49);
  for(int i=0;i<15;i++){
    int notes[]={62,65,67,69,72,69,74,69,67,69,72,74,77,79,81};
    synth(32+.5*i,notes[i],.34,.88,0,noise()*.38);
    if(i%2==0)zheng(32+.5*i,notes[i],.76,.18,0,.26,.13,.53);
    if(i<12 && i%3==0)synth(32+.5*i,notes[i]-12,1.17,.72,1,-.15);
  }
  for(int i=0;i<5;i++)snare(39+i*.128,.35+.097*i,-.34);
  rise(39.86,3.77,.81);
  // Boss reveal. Let the delayed fragments disappear into the gong.
  gong(40,1.);boom(40,.97,1.38);
  chordsAt(10,1.53,1.,4);
  synth(40,38,1.87,.98,4);synth(40,45,1.36,.8,4);
  zheng(40,50,.82,-.14,0,.77,.12,1.2);
  bell(40.13,86,.7,-.39);
  taiko(42.03,.71,.71,.05);taiko(42.48,.52,1.26,-.24);
  rise(43.89,1.77,.89);sweepZ(43.96,.95,-.39);
  // Full theme. Stacked airy and plucked attacks over the synth.
  for(int bar=11;bar<16;bar++){
    int base=4*bar;
    if(bar<15){
      groove(bar,bar>=13?3:2);
      ostinato(bar,.82);
      chordsAt(bar,3.85,.73,2);
      chordsAt(bar,1.075,.66,4);
      chordsAt(bar,3.71,.43,5);
    }
    if(bar==11||bar==14)crash(base,1.07);
  }
  for(auto n:hookA){
    synth(44+n.t,n.k,n.dur,.97*n.strength,1);
    zheng(44+n.t+.008,n.k,.87*n.strength,-.22,0,.26,.12,.8);
    if(n.dur>.32){
      dizi(44+n.t,n.k+12,n.dur+.076,.91,.19,1.31);
      synth(44+n.t,n.k-12,n.dur,.46,1,-.16);
    }
  }
  for(int i=0;i<8;i++){
    int notes[]={60,62,64,67,69,72,74,79};
    synth(52+.5*i,notes[i],.45,1.12,0,noise()*.32);
    zheng(52+.5*i,notes[i],.76,.22,0,.26,.13,.61);
    if(i%2==0)synth(52+.5*i,notes[i],.75,.84,1,.05);
  }
  rise(55.96,3.72,.69);
  for(auto n:hookA)if(n.t<=5.1){
    synth(56+n.t,n.k,n.dur,.95*n.strength,1);
    synth(56+n.t,n.k+12,n.dur,.65*n.strength,1,.14);
    zheng(56+n.t+.005,n.k,.84*n.strength,-.24,0,.35,.15,.83);
  }
  // Wind-up and a deliberately short rest before the finish.
  kick(60,1.);bassnote(60,24,1.53,1.,1.);crash(60,.94,.74,-.3);taiko(60,.72,.84,.26);
  for(int i=0;i<6;i++){
    snare(60.27+i*.227,.23+.094*i,.19*noise());
    hat(60.27+i*.227,.57,.43,.17);
  }
  rise(61.72,2.62,.85);
  kick(62,.93);crash(62,.82,.78);taiko(62,.98,.82,-.16);
  synth(62,38,1.14,1.01,4);synth(62,45,.98,.9,4);
  zheng(62,74,.97,.08,0,.52,.12,.72);
  int cascade[]={86,84,81,79,77,74,72};
  for(int i=0;i<7;i++)zheng(63.19+i*.104,cascade[i],.27+.044*i,-.44+.13*i,0,.3,.11,.36);
  // Logo. Chord spreads, leaving a short high overtone and the first note.
  gong(64,.91);boom(64,.91,2.25);crash(64,.73,1.92);
  chordsAt(16,4.7,.86,2);chordsAt(16,1.21,.63,4);
  synth(64,38,3.22,.81,2,.03);synth(64,69,4.23,.48,5,-.3);
  for(int i=0;i<6;i++){
    int notes[]={50,57,62,65,69,74};
    zheng(64+i*.064,notes[i],i==5?.99:.66,-.44+i*.13,0,.59,.21,1.86);
  }
  dizi(64.23,74,2.05,.85,.23,.96);
  bell(64.34,81,.85,.36);bell(65.028,86,.57,-.32);
  bell(66.487,81,.74,-.42);zheng(66.48,69,.64,-.04,0,.64,.28,1.8);
}
void writeWav(const char* path,double level){
  FILE* file=fopen(path,"wb"); if(!file){perror(path);exit(1);}
  auto bytes=[&](unsigned x,int len){for(int i=0;i<len;i++)fputc((x>>(i*8))&255,file);};
  fwrite("RIFF",1,4,file);bytes(36+nFrames*6,4);fwrite("WAVEfmt ",1,8,file);
  bytes(16,4);bytes(1,2);bytes(2,2);bytes(rate,4);bytes(rate*6,4);bytes(6,2);bytes(24,2);
  fwrite("data",1,4,file);bytes(nFrames*6,4);
  double prev=1,peak=0,rms=0,l2=0,r2=0,lr=0;
  LP al,ar,width,wl,wr;
  for(int i=0;i<nFrames;i++){
    double time=i/rate;
    // Small spaces around editorial accents keep the attack of the next shot legible.
    double lift=1.+.073*ramp(3.24,3.03,time)+.039*ramp(17.6,17.72,time);
    for(double mark:{6.4,16.,17.6,24.8,25.6}) {
      double gap=mark-time;
      lift*=1.-.68*ramp(.166,.075,gap)*ramp(.001,.046,gap);
    }
    St x=out[i]*.96 + drum[i]*.93 + pad[i]*side[i]*.78 + hook[i]*(.862*side[i]) + (sub[i]+bass[i])*duck[i] + fx[i]*.83;
    double broad=width.high((x.l-x.r)*.48,148);
    double wash=0;
    if(i>1200){
      const St h=hook[i-ix(.014+.003*sine(time*.92))];
      const St w=pad[i-ix(.021+.003*sine(time*.54))];
      wash=.22*wl.high((h.l+h.r)*.5,472)-.15*wr.high((w.l+w.r)*.5,549);
    }
    x+=St{broad+wash,-broad-wash};
    x=x*(.98*lift);
    x={al.high(x.l,23),ar.high(x.r,23)};
    x=x.sat(1.04)*.98;
    out[i]=x*(db(level)*gate(i/rate,sec,.002,.85));
  }
  for(int i=0;i<nFrames;i++){
    if(i%80==0){
      double x=0;
      for(int k=i;k<min(nFrames,i+320);k++)x=max(x,out[k].peak());
      double target=min(1.,.77/(x+.000001));
      prev=min(target,prev+(1.-prev)*.022);
    }
    auto x=out[i]*prev;
    peak=max(x.peak(),peak);rms+=(x.l*x.l+x.r*x.r)*.5;
    l2+=x.l*x.l;r2+=x.r*x.r;lr+=x.l*x.r;
    for(auto a:{x.l,x.r})bytes(int(round(a*8388607+(noise()+noise())*.5)),3);
    if((i+1)%ix(1.6)==0){
      int bar=i/ix(1.6);
      printf("%2d  %5.1fs  rms %+5.1fdB, peak %+5.1fdB, rho %.2f\n",bar+1,bar*1.6,10*log10(rms/ix(1.6)),20*log10(peak),lr/sqrt(l2*r2));
      rms=peak=l2=r2=lr=0;
    }
  }
  fclose(file);
}
int main(int argc,char** argv){
  compose();phrase();hall();
  writeWav(argc>1?argv[1]:"output/launch/score.wav",argc>2?atof(argv[2]):-3.28);
  return 0;
}
