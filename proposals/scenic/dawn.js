// Broad strokes of cloud moving obliquely through apricot light.
// Build gaps in the pigment so the warm color shows through in long slivers.
function dawn({raster}) {
  const {noise,smooth,mix,contour}=Studio;
  const {sin,cos,exp}=Math;
  const bell=x=>exp(-x*x);
  const form=contour([[-.1,.46],[.00,.52],[.10,.65],[.19,.592],[.315,.68],[.40,.608],
    [.535,.705],[.63,.56],[.703,.52],[.788,.57],[.88,.444],[.961,.528],[1.1,.56]]);
  const bank=new Float32Array(480);
  const rimLight=new Float32Array(480);
  return raster(480,270,(data,w,h,t)=>{
    const drift=.038*sin(t*.064), curl=.032*cos(.08*t);
    for(let i=0;i<w;i++) {
      const x=i/w+drift;
      const scallop=.018*noise(x*24+.07*t,10);
      bank[i]=form(x)+scallop+.019*sin(8*x+t*.124);
      rimLight[i]=.26+.83*smooth(-.54,.54,noise(6*x+t*.049,13)+.24*sin(15*x+.063*t));
    }
    for(let j=0,p=0;j<h;j++) {
      const y=(j+.5)/h;
      for(let i=0;i<w;i++,p+=4) {
        const x=(i+.5)/w;
        const u=x+drift;
        const wash=noise(3.4*u,3.25*y-.025*t);
        const rise=.28*(x-.5)+.063*sin(x*5.6-.9+curl*5);
        const v=y+rise+.037*wash;
        const air=y+.112*(x-.5)+wash*.033;
        const pink=smooth(-.10,.57,air), peach=smooth(.34,.81,air);
        let r=mix(mix(101,203,pink),245,peach);
        let g=mix(mix(72,122,pink),173,peach);
        let b=mix(mix(147,161,pink),126,peach);

        // Three different wind speeds pull out the feathered ends of the
        // cloud shapes. Keep one open, quiet passage through the middle.
        const billow=noise(5*u+wash*.45,8*v+.032*t);
        const shear=noise(8*u+.023*t,v*16+billow*.65);
        const thread=noise(x*16-.038*t,v*37+shear*.51);
        const pigment=.61*billow+.32*shear+.13*thread;
        const clear=bell((v-.51-.036*cos(5*u))/.135);
        const warmth=clear*(.53+.25*wash+.22*shear);
        r+=warmth*29; g+=warmth*32; b+=warmth*6;

        // Broken rose cirrus at the upper left, with light along its underside.
        const slip=v-.245-.078*pigment+.051*sin(5*u+curl);
        const wisp=smooth(-.34,.45,pigment)*bell(slip/.15);
        const fringe=bell((slip-.034)/.033)*smooth(-.28,.35,shear);
        r+=wisp*24+fringe*14; g+=wisp*9+fringe*10; b+=fringe*4;

        // Broad, scalloped lavender strokes interleave with pale openings.
        const leeward=noise(11*u+.48*billow,6.8*y+.022*t);
        const shade=noise(6*u-.17*leeward,4.7*y-.015*t);
        const fluff=noise(29*u+.7*leeward,14*y+.043*t+.54*shear);
        const crest=.072*leeward+.028*fluff+.011*noise(u*54,y*36+.012*t);
        const puff=.075*Math.tanh(crest/.075);
        const edge=y-bank[i]+puff+.036*shade;
        const low=smooth(-.036,.10,edge);
        const opening=bell((edge-.15+.11*shade+.067*shear)/.11)*smooth(-.4,.55,-billow)*smooth(.38,.8,y);
        // Let the exposed tips pick up sky color where the wind draws them thin.
        const tip=smooth(.02,-.064,y-bank[i])*smooth(.73,.86,x);
        const weight=low*(.91-.62*opening)*(1-.59*tip);
        const sun=smooth(-.77,.84,.33*wash+.59*shade+.36*leeward+.13*fluff-.12*y);
        const light=sun+.19*(1-sun)**3;
        const rim=bell((edge-.005)/.031)*(.44+.2*wash+.17*fluff+.18*shear)*rimLight[i];
        const backing=bell((edge+.061+.065*billow)/.076)*(.48+.4*shear);
        r=mix(r,208,.48*backing);
        g=mix(g,124,.43*backing);
        b=mix(b,166,.59*backing);
        data[p]=mix(r,133+87*light,weight)+41*rim;
        data[p+1]=mix(g,95+67*light,weight)+44*rim;
        data[p+2]=mix(b,170-15*light,weight)+27*rim;
      }
    }
  });
}
