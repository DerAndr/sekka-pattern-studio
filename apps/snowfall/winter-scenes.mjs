import { winterVillage } from './village.mjs?v=village1';

// The skyline, mountains and trees are rasterized once per scene and viewport.
const tau = Math.PI * 2;
const rand = n => Math.abs(Math.sin(n * 45.237 + 17) * 7236.31) % 1;
const ice = '#d7f3ff', ink = '#091630', gold = '#ffdb83', cyan = '#59f6ff';
const festive = ['#ff5751', '#41dfc4', '#ffcc3b', '#a299ff'];

function box(c,x,y,w,h,color,r=0) {
  c.fillStyle=color;
  if (!r) return c.fillRect(x,y,w,h);
  c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
}
function dot(c,x,y,r,color) {
  c.fillStyle=color;
  c.beginPath(); c.arc(x,y,r,0,tau); c.fill();
}
function path(c,color,points,width=0) {
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  if(width) { c.lineWidth=width; c.strokeStyle=color; c.stroke(); }
  else { c.fillStyle=color; c.fill(); }
}
function glow(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(1,color+'00');
  dot(c,x,y,r,g);
}
function sparkle(c,x,y,r,color) {
  const pts=[];
  for(let i=0;i<10;i++) {
    const a=i*tau/10-Math.PI/2, d=i%2?r*.46:r;
    pts.push(x+Math.cos(a)*d,y+Math.sin(a)*d);
  }
  path(c,color,pts);
}
function skyline(c,w,h) {
  const unit=Math.min(1.5,h/670,w/475);
  for(let layer=0;layer<3;layer++) {
    let x=-12;
    for(let i=0;x<w;i++) {
      const n=i+layer*61;
      const bw=Math.ceil((20+rand(n)*39)*unit);
      const side=Math.abs((x+bw/2)/w-.5)*2;
      const top=h*(.77+.07*layer-(.08+.33*side)*rand(n+13));
      const color=['#533350','#281e40','#0d1730'][layer];
      box(c,x,top,bw,h-top,color);
      if(rand(n+21)>.46) {
        box(c,x+bw*.24,top-10,bw*.52,12,color);
        box(c,x+bw*.48,top-22,1,24,color);
        dot(c,x+bw*.48,top-22,1.3,'#ff8480');
      }
      if(layer) {
        const step=Math.max(5,Math.round(7*unit));
        const light=rand(n+10)>.6?'#adaffc':gold;
        for(let y=top+5;y<h*.94;y+=step) for(let u=x+4;u<x+bw-4;u+=step)
          if(rand(u+y*71)>.48) box(c,u,y,step*.54,step*.47,light+(layer===1?'99':'da'));
      }
      x+=bw+1;
    }
  }
  // An illuminated suspension bridge with a commuter train.
  const deck=h*.91;
  for(let i=0;i<2;i++) {
    const x=w*(i?.86:.14);
    box(c,x-5,h*.65,10,h*.35,ink);
    box(c,x-2,h*.65,4,h*.25,'#ea9964');
    dot(c,x,h*.65,3,gold);
  }
  for(let x=0;x<w;x+=3) {
    const y=h*(.85-.2*((x/w-.5)/.36)**2);
    dot(c,x,y,1.7,'#ffce87');
    if(x%15===0) box(c,x,y,1,deck-y,'#f8c389ac');
  }
  box(c,0,deck,w,h-deck,ink);
  box(c,0,deck,w,2,gold);
  for(let i=0;i<550;i++) box(c,w*rand(i),deck+h*.09*rand(i+27),1+rand(23*i)*11,1,i%3?'#6466b877':'#ffaf62bb');
}
function city(c,w,h,t) {
  const s=Math.min(1.6,h/680,w/480), x=((t/20+.25)%1)*(w+302*s)-10*s;
  c.save(); c.translate(x,h*.91); c.scale(s,s);
  for(let i=0;i<4;i++) {
    const a=-i*72;
    box(c,a-71,-20,70,19,'#466595',4);
    box(c,a-70,-5,69,2,'#ff6a63');
    for(let j=0;j<7;j++) box(c,a-66+9*j,-17,6,8,'#ffe7ac',1);
  }
  glow(c,0,-6,16,gold);
  c.restore();
  const px=(t/36%1)*w*1.35-w*.13, py=h*(.42-.26*px/w);
  path(c,'#f8c4db66',[px-w*.09,py+h*.023,px,py],1.3);
  path(c,ice,[px+12,py-3,px-9,py+5,px-2,py,px-9,py-6,px+1,py-2]);
  if(t%2<.35) glow(c,px-6,py-5,6,'#ff4646');
}

function japan(c,w,h) {
  const m=Math.min(w,h);
  const portrait=w<h*.84;
  const x=w*(portrait?.852:.78), y=h*(portrait?.475:.43), radius=m*.086;
  glow(c,x,y,radius*2.7,'#ffbe83');
  dot(c,x,y,radius,'#ffe3bd');
  for(let i=0;i<13;i++) box(c,w*rand(i),h*(.41+rand(i+5)*.27),w*(.05+rand(i+14)*.21),1+i%4,'#ffd7af56',2);
  // Snowcap and sloping shoulders of Mount Fuji.
  c.save(); c.translate(w*(portrait?.82:.76),h*(portrait?.63:.56)); c.scale(m/640,Math.max(m,h*.84)/640);
  path(c,'#4e3455',[-355,204,-180,126,-104,79,-19,0,19,0,103,87,169,123,340,210,530,320,-530,320]);
  path(c,'#f5d6db',[-104,79,-19,0,19,0,95,80,40,44,55,68,7,27,-4,57,-14,32,-64,79,-49,48]);
  c.restore();
  for(let j=0;j<3;j++) {
    const pts=[0,h];
    for(let i=0;i<=w+6;i+=6) pts.push(i,h*(.78+j*.06+.036*Math.cos(i/w*9+j*2)+.013*rand(i+j)));
    path(c,['#66334a','#342038','#19162f'][j],[...pts,w,h]);
  }
  // Pagoda roofs turn upward at their snowy eaves.
  c.save(); c.translate(w*.145,h*.91); c.scale(m/650,m/650);
  box(c,-2,-333,4,340,'#251935');
  for(let i=0;i<7;i++) dot(c,0,-325+i*6,2+i*.55,gold);
  for(let i=0;i<5;i++) {
    const roof=-40-i*50, r=101-i*11;
    box(c,-r*.51,roof,r*1.02,52,'#802c33');
    box(c,-r*.45,roof+10,r*.9,26,'#32162a');
    for(let j=-3;j<=3;j++) box(c,r*j*.116-3,roof+14,6,17,gold);
    box(c,-r*.62,roof+37,r*1.24,5,'#f56341');
    c.beginPath(); c.moveTo(-r,roof-10);
    c.quadraticCurveTo(-r*.53,roof-4,0,roof-42);
    c.quadraticCurveTo(r*.53,roof-4,r,roof-10);
    c.lineTo(r*.71,roof+7); c.lineTo(-r*.71,roof+7); c.closePath();
    c.fillStyle='#241a35'; c.fill();
    c.strokeStyle='#ffae77'; c.lineWidth=2; c.stroke();
    c.beginPath(); c.moveTo(-r,roof-11); c.quadraticCurveTo(-r*.5,roof-5,0,roof-44);
    c.quadraticCurveTo(r*.5,roof-5,r,roof-11); c.strokeStyle='#ffe2d8'; c.lineWidth=5; c.stroke();
  }
  c.restore();
  c.save(); c.translate(w*.872,h*.955); c.scale(m/720,m/720);
  for(const dx of [-51,51]) {
    box(c,dx-6,-125,12,145,'#b52f29');
    box(c,dx-8,-22,16,42,ink);
  }
  box(c,-72,-102,144,8,'#e34d2b');
  box(c,-83,-134,166,12,'#dc4529');
  path(c,ink,[-96,-147,-43,-140,43,-140,96,-147,86,-132,-86,-132]);
  path(c,ice,[-96,-147,-43,-140,43,-140,96,-147],4);
  c.restore();
}
function lantern(c,x,y,s) {
  c.save(); c.translate(x,y); c.scale(s,s);
  glow(c,0,0,36,'#ff8246');
  box(c,-10,-14,20,27,'#f95c35',7);
  box(c,-7,-13,14,24,'#ffb342',6);
  box(c,-4,-12,8,21,'#ffe491',4);
  for(const y of [-15,11]) box(c,-7,y,14,3,'#632039');
  box(c,-1,14,2,8,gold);
  c.restore();
}
function lanterns(c,w,h,t) {
  for(let i=0;i<13;i++) {
    const a=(rand(i)+t/(26+rand(i+7)*22))%1;
    const u=(.04+.26*rand(i+8));
    lantern(c,w*(i%2?u:1-u)+12*Math.sin(5*a+i),h*(1.07-1.17*a),(.3+.59*rand(i+12))*(1-a*.45));
  }
}

function circuit(c,w,h) {
  const horizon=h*.78;
  const r=Math.min(w*.16,h*.083);
  glow(c,w*.5,horizon,r*2.45,'#9b37ff');
  c.save();
  c.beginPath(); c.arc(w*.5,horizon,r,0,tau); c.clip();
  const g=c.createLinearGradient(0,horizon-r,0,horizon);
  g.addColorStop(0,'#ffaf83'); g.addColorStop(1,'#ff3dcd');
  for(let i=0;i<14;i++) box(c,0,horizon-r+i*r/14,w,r/14*(1-i*.045),g);
  c.restore();
  for(let side of [-1,1]) {
    for(let i=0;i<17;i++) {
      const x=w*(.5+side*(.18+i*.022)), y=h*(.77-(i+2)*.018*(.22+rand(i)));
      const b=w*.028, color=i%3?cyan:'#fd60df';
      box(c,x,y,b,horizon-y,ink);
      path(c,color,[x,y,b+x,y,b+x,horizon],1.25);
      for(let j=1;j<5;j++) box(c,x+3,y+j*6,b*.6,1,color);
    }
  }
  box(c,0,horizon,w,h-horizon,'#080e30');
  box(c,0,horizon,w,2,cyan);
  for(let i=-16;i<=16;i++) path(c,'#27b7ff99',[w*.5+i*w/32,horizon,w*.5+i*w/6,h],1);
}
function future(c,w,h,t) {
  for(let i=0;i<12;i++) {
    const a=(i+t*1.5)%12/12;
    box(c,0,h*(.78+.22*a*a),w,1+a,'#3ddcffad');
  }
  for(let i=0;i<26;i++) {
    const a=(rand(i)+t/(4+rand(i+14)*10))%1;
    const x=w*(.5+(i%2?-1:1)*(.18+.34*rand(i+41))), y=h*(.74-.8*a);
    const color=i%3?cyan:'#ff63e3';
    box(c,x,y,1,34,color+'55'); glow(c,x,y,5,color);
  }
  for(let i=0;i<3;i++) {
    const x=w*((t/(10+i*3)+i*.35)%1*1.4-.2), y=h*(.32+.22*Math.sin(4*x/w+2*i));
    path(c,'#9affff',[x-6,y-3,x+15,y,x-5,y+4,x-2,y]);
    path(c,cyan,[x-4,y,x-65,y],1.3); glow(c,x-5,y,8,cyan);
  }
}
function wonderland(c,w,h) {
  const size=Math.min(w/465,h/650,1.8);
  for(let i=0;i<2;i++) {
    c.save(); c.translate(w*(i?.90:.10),h*.84); c.scale(size,size);
    for(let j=0;j<3;j++) {
      const y=-206+j*48, b=42+j*15;
      path(c,j%2?'#17978c':'#106472',[0,y,b,y+94,-b,y+94]);
      path(c,ice,[-b,y+94,-b*.52,y+86,-b*.14,y+91,b*.4,y+86,b,y+94,b,y+98,-b,y+98]);
      for(let z=0;z<5;z++) dot(c,b*(z-2)*.34,y+70-z%2*13,5,festive[(z+j+i)%4]);
    }
    sparkle(c,0,-207,20,gold);
    c.restore();
  }
  for(let j=0;j<2;j++) {
    const pts=[0,h];
    for(let x=0;x<w+5;x+=4) pts.push(x,h*(.78+j*.095+.04*Math.sin(x/w*8+3*j)));
    path(c,j?'#98c9fa':'#d7f4ff',[...pts,w,h]);
  }
  // Strings of party lights in the upper corners.
}
function lights(c,w,h,t) {
  for(const side of [1,-1]) {
    const curve=[];
    for(let i=0;i<=14;i++) curve.push(w*(side===1?i/38:1-i/38),h*(.15+.05*Math.sin(i*.32)-i*.008));
    path(c,'#082346',curve,2);
    for(let i=0;i<14;i+=2) {
      const x=curve[i*2], y=curve[i*2+1];
      box(c,x-1,y,2,9,ink);
      const color=festive[i/2%4];
      glow(c,x,y+11,15+6*Math.cos(i-t*2),color); dot(c,x,y+11,5,color); dot(c,x-1,y+9,1.6,'#fff');
    }
  }
}
function train(c,w,h,t) {
  lights(c,w,h,t);
  const s=Math.min(1.7,h/650,w/390);
  const y=h*(w<740?.80:.89);
  box(c,0,y,w,4,'#355082');
  for(let i=0;i<w;i+=20*s) box(c,i,y+4,10*s,4,'#6180a0');
  c.save();
  c.translate(((t/19+.48)%1)*(w+320*s)-60*s,y); c.scale(s,s);
  for(let j=0;j<5;j++) {
    const a=(t*.63+j/5)%1;
    c.globalAlpha=.73*(1-a);
    dot(c,30-a*104,-62-a*85,5+18*a,'#fff');
  }
  c.globalAlpha=1;
  for(let i=0;i<3;i++) {
    const x=-i*100;
    box(c,x-55,-16,108,6,ink);
    box(c,x-43,-35,88,21,festive[i],5);
    for(let side of [-1,1]) {
      const wheel=x+side*25;
      dot(c,wheel,-11,11,ink); dot(c,wheel,-11,8,gold);
      dot(c,wheel+5*Math.sin(t*7),-11-5*Math.cos(t*7),2,'#d84138');
    }
    if(i) {
      for(let j=0;j<3;j++) {
        const a=x-39+j*26, b=-52-(j%2)*10;
        box(c,a,b,24,-b-35,festive[(j+i+1)%4],2);
        box(c,a+10,b,4,-b-35,'#fff2bb');
        for(const side of [-1,1]) dot(c,a+12+side*4,b-2,3.8,gold);
      }
    }
  }
  box(c,-44,-63,48,41,'#ed4941',3);
  box(c,-38,-59,36,23,ink,4);
  // A bear in the driver's cab.
  for(let a of [-29,-11]) dot(c,a,-54,4,'#ee9d53');
  dot(c,-20,-47,11,'#ffb964'); dot(c,-20,-43,6,'#ffdfaf');
  for(let a of [-25,-15]) dot(c,a,-49,1.6,ink);
  dot(c,-20,-45,2,ink);
  box(c,-50,-69,59,8,gold,4);
  box(c,23,-59,14,28,ink);
  box(c,18,-64,24,9,'#ff5746',3);
  box(c,4,-43,44,21,'#00acbd',6); box(c,37,-43,5,21,gold);
  glow(c,49,-29,16,gold); dot(c,49,-29,5,'#fffbb0');
  c.restore();
}
function villageStars(c,w,h,t) {
  for(let i=0;i<10;i++) {
    const a=(t/12+rand(i))%1;
    const x=w*(.1+.8*rand(i+8))+Math.sin(a*6+i)*16;
    const y=h*(.84-a*.28);
    c.globalAlpha=.78*Math.sin(a*Math.PI);
    glow(c,x,y,8,gold); dot(c,x,y,1.6,ice);
  }
  c.globalAlpha=1;
}

export function scenery() {
  let key, layer, start, animateVillage;
  const backgrounds={city:skyline,japan,tech:circuit,toys:wonderland,village:winterVillage};
  const motion={village:villageStars,city,japan:lanterns,tech:future,toys:train};
  return (ctx,w,h,theme,t,events=[],music=null,towerTime) => {
    const now=t;
    if(t && !start) start=t;
    t=t ? t-start : 0;
    const next=[w,h,theme].join('/');
    if(key!==next) {
      key=next;
      layer=null;
      if(backgrounds[theme]) {
        layer=document.createElement('canvas');
        layer.width=Math.ceil(w); layer.height=Math.ceil(h);
        animateVillage=backgrounds[theme](layer.getContext('2d'),w,h);
      }
    }
    if(layer) ctx.drawImage(layer,0,0);
    if(theme==='village') animateVillage(ctx,t,now,events,music,towerTime);
    motion[theme](ctx,w,h,t);
  };
}

function rocket(c,t,angle) {
  c.save();
  c.rotate(angle);
  path(c,'#ffcb47',[-6,13,0,34+4*Math.sin(t*33),6,13]);
  path(c,'#ff553a',[-14,18,0,-19,14,18,0,13]);
  box(c,-8,-16,16,30,'#fffbdd',8);
  path(c,'#ff5840',[-8,-10,0,-23,8,-10]);
  dot(c,0,-3,5,'#123b6e'); dot(c,0,-3,3,cyan);
  c.restore();
}
export function respond(c,theme,event,age,sprites,tinted) {
  const {x,y}=event;
  if(age<0) return;
  c.save();
  c.translate(x,y);
  if(theme==='japan') {
    c.globalAlpha=Math.min(1,5-age);
    lantern(c,22*Math.sin(age*1.6),-age*68,1.3);
  } else if(theme==='tech') {
    for(let i=0;i<4;i++) {
      const a=age-i*.18;
      if(a<0||a>1.8) continue;
      c.globalAlpha=1-a/1.8;
      c.beginPath(); c.arc(0,0,10+160*a,0,tau);
      c.strokeStyle=i%2?cyan:'#ff63e3'; c.lineWidth=2; c.stroke();
      for(let j=0;j<6;j++) {
        const b=tau*j/6+a, r=10+160*a;
        dot(c,Math.sin(b)*r,Math.cos(b)*r,3,cyan);
      }
    }
  } else {
    let a=age;
    if(theme==='toys') {
      const travel=Math.min(165,y*.68);
      const drift=event.drift ?? 0;
      const position=u=>[drift*(1-(1-u)**2),-travel*u*u];
      for(let j=1;j<=16;j++) {
        const u=age-j*.026;
        if(u<0 || u>1) continue;
        const [px,py]=position(u);
        c.globalAlpha=1-j/17;
        sparkle(c,px+Math.sin(j*4)*4,py,6-j*.25,j%2?gold:ice);
      }
      c.globalAlpha=1;
      c.translate(...position(Math.min(1,age)));
      if(age<1) {
        rocket(c,age,Math.atan2(drift*(1-age),Math.max(28,travel*age)));
        c.restore();
        return;
      }
      a-=1;
    }
    if(a<2.6) {
      const count=theme==='village'?14:32;
      for(let j=0;j<count;j++) {
        const b=tau*j/count, r=(1-Math.exp(-a*3.1))*(theme==='village'?80:154)*(.5+rand(j)*.5);
        const dx=r*Math.sin(b), dy=r*Math.cos(b);
        const color=theme==='village'?gold:festive[(j+Math.floor(x))%4];
        c.globalAlpha=Math.min(1,(2.6-a)*.64);
        const drop=a*a*21;
        if(theme==='city') path(c,color,[dx*.67,dy*.67+drop,dx,dy+drop],1.2);
        if(j%4===0) c.drawImage(tinted(sprites[j%sprites.length],color),dx-13,dy+drop-13,26,26);
        else sparkle(c,dx,dy+drop,3+rand(j)*6,color);
      }
    }
  }
  c.restore();
}
