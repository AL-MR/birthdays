import QRCode from './vendor/qr.js';
import {crescent} from './moon.js';

// The QR code of the app: soft shapes in the colour of the night, the colours of the sun and the
// moon in two of its corners, and the emblem of the app in the middle. The emblem hides some
// squares, so the code has to repair itself. These are the four strengths, the best first: its
// number, the most squares it may lead to, and the emblem for each size, from 21 squares on in
// steps of four. A 4 stands for four squares on every side of the middle one, a letter for more
// than nine, and with a 0 there is none. No emblem takes more than 45 % of what a code can
// repair, not even in its weakest part.
export const STRENGTHS=[[2,33,'0222'],[3,57,'0022334445'],[0,177,'00022233455464657888999aaabbbccddac9cfff'],[1,177,'0000023334344555566567777889999a85a7bbcc']];
// How many squares a link needs on every side. The library only counts here.
function count(link,strength){
 const qr=new QRCode(-1,strength);qr.dataList.push({mode:4,getLength:()=>link.length,write:bits=>{bits.length+=8*link.length}});
 qr.getBestMaskPattern=qr.makeImpl=()=>{};qr.make();return qr.typeNumber*4+17;
}
// "room" is how many dots of a printer or a screen the code has, with the four empty squares on
// every side. What decides from how far away a phone can read it is the size of a square, much
// more than how much the code can repair. Only when a square has nine dots, three quarters of a
// millimetre on paper, the better strength counts more. On paper a square covers whole dots, and
// at least "least" of them. A screen scales the whole picture, so there every fraction counts.
export function codeFor(link,room,least=0){
 const fitting=STRENGTHS.map(([strength,most,emblems])=>{const n=count(link,strength),dots=room/(n+8);return {strength,n,emblems,dots:n>most?0:least?Math.floor(dots):dots}});
 for(const {strength,n,emblems,dots} of fitting.filter(code=>code.dots&&code.dots>=least).sort((a,b)=>Math.min(9,b.dots)-Math.min(9,a.dots))){
  const qr=new QRCode(-1,strength),half=parseInt(emblems[(n-21)/4],36);qr.addData(link);
  // Too long even for the largest code of this strength. None holds more than 2,953 letters.
  try{qr.make()}catch{continue}
  return {dots,hole:half&&2*half+1,rows:Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>qr.isDark(y,x)?1:0).join(''))};
 }
 return null;
}

const NIGHT='#2a1f3e',TURN=Math.PI*2;
// The sun and the moon in the corners. A black and white printer makes a colour of black dots
// with white between them, and with the lighter ones two of three readers often miss the
// corner. So on paper they are nearly black.
const BRIGHT=['#8a5a12','#2c6955'];
export const INKS=['#2e1e06','#0d261e'];
// A rectangle with its own roundness at each corner, from the upper left one onwards.
function shape(path,x,y,w,h,[a,b=a,c=a,d=a]){
 path.moveTo(x+a,y);path.lineTo(x+w-b,y);path.arcTo(x+w,y,x+w,y+b,b);path.lineTo(x+w,y+h-c);path.arcTo(x+w,y+h,x+w-c,y+h,c);
 path.lineTo(x+d,y+h);path.arcTo(x,y+h,x,y+h-d,d);path.lineTo(x,y+a);path.arcTo(x,y,x+a,y,a);path.closePath();
}
// The sun of the emblem stands exactly in the middle: many codes have a small mark there, by
// which a camera finds its way, and to a camera this sun looks like it. So around the sun there
// is a dark ring of about one square, and the moon begins only behind it. In the smallest emblem,
// five squares wide, there is no room for a moon between this ring and the edge.
function drawEmblem(ctx,middle,hole){
 const small=hole<9,side=hole-(small?1:1.4),near=small?2.25:Math.max(2.6,.27*side),far=(small?.46:.44)*side,off=.05*side*Math.SQRT1_2;
 ctx.translate(middle,middle);ctx.beginPath();shape(ctx,-side/2,-side/2,side,side,[side*.24]);ctx.fillStyle='#403650';ctx.fill();
 if(far>near){ctx.translate(-off,off);ctx.fillStyle='#f4eefa';ctx.fill(crescent(far-.05*side,near+.05*side,.1*side));ctx.translate(off,-off)}
 ctx.beginPath();ctx.arc(0,0,Math.max(1.5,.165*side),0,TURN);ctx.fillStyle='#f2c27a';ctx.fill();
}
// Draws a code that is "size" dots wide from a whole dot of the canvas onwards. The four empty
// squares around it belong to the place where it stands.
export function drawCode(ctx,{rows,hole},size,[sun,moon]=BRIGHT){
 const n=rows.length,step=size/n,at=i=>Math.round(i*step),from=(n-hole)/2,to=from+hole;
 const grid=rows.map((row,y)=>Array.from(row,(square,x)=>square==='1'&&!((x<7||x>=n-7)&&y<7||x<7&&y>=n-7)&&!(x>=from&&x<to&&y>=from&&y<to)));
 const dark=(x,y)=>grid[y]?.[x],corner=(x,y)=>dark(x,y)?0:.32*step;
 // Squares that touch become one shape, and its corners are round. With rounder ones, or with
 // filled hollows, a phone would have to come closer. All of them begin and end on whole dots,
 // so there is no gap between two rows.
 ctx.fillStyle=NIGHT;
 for(let y=0;y<n;y++){
  ctx.beginPath();
  for(let x=0;x<n;x++)if(dark(x,y)){
   const start=x;while(dark(x+1,y))x++;
   shape(ctx,at(start),at(y),at(x+1)-at(start),at(y+1)-at(y),[corner(start,y-1),corner(x,y-1),corner(x,y+1),corner(start,y+1)]);
  }
  ctx.fill();
 }
 ctx.save();ctx.scale(step,step);
 // By these corners a camera finds the code. Round dots in them are missed more often.
 for(const [x,y,colour] of [[0,0,sun],[n-7,0,moon],[0,n-7,NIGHT]]){
  ctx.beginPath();shape(ctx,x,y,7,7,[1.6]);shape(ctx,x+1,y+1,5,5,[.9]);ctx.fillStyle=NIGHT;ctx.fill('evenodd');
  ctx.beginPath();shape(ctx,x+2,y+2,3,3,[.7]);ctx.fillStyle=colour;ctx.fill();
 }
 if(hole)drawEmblem(ctx,n/2,hole);ctx.restore();
}
