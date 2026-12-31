import {calendars,cleanName} from './core.js';
import {yearBounds,eventsBetween} from './domain.js';
import {t,number,yearNumber,quantity,turningShort,cardWords,date,months,monthsFrom,weekday,yearName,sep} from './i18n.js';
import {moonPath,crescent} from './moon.js';
import {codeFor,drawCode,INKS} from './code.js';

// Printed pages and cards are described as plain data first, in points, and
// then drawn on a canvas. The preview, the PDF and the image all draw the same
// description. In every "text" step, x and width are the block it may use.
const font=(size,bold)=>`${bold===true?600:bold||400} ${size}px "App Plex", sans-serif`;
// Gold is the Gregorian calendar with its sun, green the Hijri one with its moon.
const colours={
 calendar:{title:'#2e2442',text:'#241f30',muted:'#5a5366',line:'#d3c9e3',g:'#8a5a12',h:'#2c6955',gold:'#f2c27a',cream:'#fbf6fd',haze:'#d8cfe6'},
 card:{title:'#f2c27a',text:'#fbf6fd',muted:'#d3c8e2'}
};
// Paper is A4, lying. A print shop can enlarge it.
export const PAGE={width:841.89,height:595.28};
const estimate=(text,size)=>Array.from(text).length*size*.56;
// Widths grow evenly with the text size, so measure each text only once.
export function createMeasure(){
 const ctx=document.createElement('canvas').getContext('2d'),widths=new Map();
 return (text,size,bold=false)=>{
  const key=bold+text;
  if(!widths.has(key)){ctx.font=font(100,bold);widths.set(key,ctx.measureText(text).width/100)}
  return widths.get(key)*size;
 };
}
const letters=word=>typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(word)].map(s=>s.segment):Array.from(word);
// Break between words, but not at a no-break space. Only a word longer than a
// whole line is cut, and not one that fills its line and seems longer by a rounding.
function wrap(text,width,size,measure,bold=false){
 const lines=[];let line='';
 for(const word of text.split(/[^\S\u00a0]+/u).filter(Boolean)){
  const longer=line?line+' '+word:word;
  if(measure(longer,size,bold)<=width+.01){line=longer;continue}
  if(line){lines.push(line.replace(/\u00a0·$/,''));line=''}
  for(const letter of letters(word)){
   if(line&&measure(line+letter,size,bold)>width+.01){lines.push(line);line=''}
   line+=letter;
  }
 }
 if(line||!lines.length)lines.push(line);
 return lines;
}
// A name in the other script keeps its brackets and full stop on the right side.
// Only what is drawn gets these marks: in a record they would count as letters.
const own=name=>{const mark=/^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(name)?'\u200f':'\u200e';return mark+name+mark};
const write=(page,text,place)=>page.ops.push({type:'text',text,...place});

const total=list=>list.reduce((sum,n)=>sum+n,0);
// Rows are equally high, unless a full one needs some of the room that the others leave.
// If all of it is not enough, the fullest ones are cut to the same height.
function share(needs,room){
 const even=room/needs.length,spare=room-total(needs);
 if(Math.max(...needs)<=even)return needs.map(()=>even);
 if(spare>=0)return needs.map(n=>n+spare/needs.length);
 for(let most=even;;){
  const low=needs.filter(n=>n<=most),next=(room-total(low))/(needs.length-low.length);
  if(next-most<.01)return needs.map(n=>Math.min(n,next));
  most=next;
 }
}
// The same numbers every time: a page must not change when it is drawn again.
const dice=seed=>()=>(seed=seed*16807%2147483647)/2147483647;
// How much of the moon is lit on a day of the Hijri month, from 0 to 1.
const light=day=>(1-Math.cos(2*Math.PI*(day-1)/29.53))/2;

// The white card with the code, not wider than "wide". Every square covers whole dots of a
// printer with 300 dots to the inch, and four empty ones belong around them. With fewer than
// six dots, half a millimetre, a phone would have to come very close.
const DOT=72/300;
function cardFor(link,wide){const code=link&&codeFor(link,wide/DOT,6);return code?{code,size:(code.rows.length+8)*code.dots*DOT}:null}

// "calendar" is the calendar of the pages, "birthdays" are those that they show.
export function createCalendarDocument(records,options,measure=estimate){
 const {calendar:c='g',year,layout='annual',locale='en',showAges=false,birthdays='both',link=''}=options;
 const bounds=yearBounds(c,year),other=c==='g'?'h':'g',rtl=locale==='ar',signs=birthdays==='both';
 const tr=(key,values)=>t(key,values,locale),join=parts=>parts.filter(Boolean).join(sep(locale)),num=n=>number(n,locale);
 const people=records.map(p=>({...p,name:cleanName(p.name).replace(/\s+/gu,' ')||tr('Unnamed')}));
 const events=eventsBetween(people,bounds.start,bounds.end,birthdays);
 const {width,height}=PAGE,pages=[],margin=26,top=24,bottom=height-36,inner=width-2*margin,side=128,gutter=18;
 const part=(day,index)=>calendars[c].parts(day)[index],hijriDay=day=>calendars.h.parts(day)[2];
 const count=n=>quantity(n,'birthday',locale),solid=text=>text.replaceAll(' ','\u00a0');
 const fit=(text,wide,size,bold)=>Math.min(size,wide/measure(text,1,bold));
 // Everything is placed by its distance from the side where reading begins, so an Arabic
 // page is an English one in a mirror. Only the moon keeps its light where it is.
 const put=(page,type,op)=>page.ops.push({type,...op,x:rtl?width-op.x-(op.width??0):op.x});
 const print=(page,text,op)=>put(page,'text',{text,...op});
 const putCode=(page,{code,size},x,y)=>put(page,'code',{x,y,width:size,height:size,code});

 // What is on a page can also be read as text, with everything there is to say.
 const extras=e=>[e.calendar!==c&&solid(date(e.day,e.calendar,true,locale)),showAges&&solid(turningShort(e.turns,e.calendar,locale))];
 const dated=e=>join([date(e.day,c,true,locale),own(e.person.name)+(rtl?'\u200f':'\u200e'),...extras(e)]);
 function tell(page,list){page.events.push(...list);page.text.push(...list.map(e=>dated(e).replaceAll('\u00a0',' ')))}
 function makePage(title,...text){const page={width,height,title,locale,ops:[],events:[],text};pages.push(page);return page}

 const calendarTitle=tr('Our family birthdays')+' — '+yearName(year,c,locale),invitation=tr('Scan to open our family');
 const byDay=new Map();for(const e of events)byDay.set(e.day,[...(byDay.get(e.day)??[]),e]);
 const kindOf=day=>[...new Set((byDay.get(day)??[]).map(e=>e.calendar))].sort().join('');
 // Weeks start on Saturday in Arabic and on Monday in English.
 const twelve=Array.from({length:12},(_,i)=>{
  const first=calendars[c].toDay(year,i+1,1),days=calendars[c].days(year,i+1),offset=(((first%7)+11)%7-(rtl?6:1)+7)%7;
  return {name:months(c,locale)[i],list:events.filter(e=>part(e.day,1)===i+1),first,days,offset,weeks:Math.ceil((offset+days)/7)};
 });
 // The months of the other calendar that a month runs through.
 const alongside=({first,days},years)=>monthsFrom(first,first+days-1,other,locale,years);

 // Along an arch the moon grows, is full at the top and leaves again.
 function moonArch(page,x,y,reach,large,look){
  for(let i=0;i<11;i++){
   const day=1+(i+.5)/11*29.53,angle=Math.PI*(1.06-1.12*i/10);
   put(page,'phase',{x:x+reach*Math.cos(angle),y:y-reach*Math.sin(angle),r:large*(.38+.62*light(day)),day,...look});
  }
 }
 // Every star keeps as far from the others as it can, so one star and a hundred and fifty
 // both look like a sky.
 function stars(page,n,box){
  const r=Math.max(1.7,Math.min(4.7+3/n,Math.sqrt(box.width*box.height/n)*.23)),random=dice(7),placed=[];
  while(placed.length<n){
   let best=[box.x+box.width*.64,box.y+box.height*.36],far=0;
   for(let i=0;i<12&&placed.length;i++){
    const x=box.x+random()*box.width,y=box.y+random()*box.height;let near=1e9;
    for(const [a,b] of placed)near=Math.min(near,(a-x)**2+(b-y)**2);
    if(near>far){best=[x,y];far=near}
   }
   placed.push(best);put(page,'star',{x:best[0],y:best[1],r:r*(.8+.35*random()),tilt:random()-.5});
  }
 }
 // The window into the night with which a sheet begins. Below the year there is a star for
 // everybody in the family, and the sun comes up behind their house.
 function nightWindow(page,{wide=side,span,card}={}){
  // A code lies in the ground below the house, on a white card with its invitation under it.
  const high=bottom-top,ground=card?card.size+27:0,middle=margin+wide/2,line=(text,y,size,look)=>print(page,text,{x:margin,y,width:wide,size,align:'center',...look});
  put(page,'night',{x:margin,y:top,width:wide,height:high,arch:true,ground,quiet:[[0,wide/2+8,wide,span?150:128]]});
  moonArch(page,middle,top+wide/2+3,wide/2-19,7.4,{night:true});
  const digits=yearNumber(year,locale),era=yearName(year,c,locale).slice(digits.length).trim(),size=era?37:43;
  const long=measure(digits,size,true),start=middle-(long+(era?5+measure(era,15,true):0))/2;let y=top+wide/2+54;
  print(page,digits,{x:start,y,width:long,size,bold:true,tone:'gold'});
  if(era)print(page,era,{x:start+long+5,y,width:40,size:15,bold:true,tone:'gold'});
  const [from,to]=[bounds.start,bounds.end].map(day=>calendars[other].parts(day)[0]);
  y+=17;line((from===to?'':yearNumber(from,locale)+' – ')+yearName(to,other,locale),y,10.5,{tone:'haze'});
  y+=7;for(const words of wrap(tr('Our family birthdays'),wide-20,18.5,measure,true)){y+=22.5;line(words,y,18.5,{bold:true,tone:'cream'})}
  if(span){y+=20;line(span,y,fit(span,wide-20,12,500),{bold:500,tone:'gold'})}
  stars(page,people.length,{x:margin+13,y:y+14,width:wide-26,height:top+high-ground-78-y-14});
  if(!card)return;
  putCode(page,card,middle-card.size/2,top+high-ground);page.text.push(invitation);
  line(invitation,top+high-13,fit(invitation,wide-20,10.5,500),{bold:500,tone:'cream'});
 }

 // One birthday: the name, the age behind it, and what stands below. With "below" the age is
 // only behind the name if "aged" says so. The date in the other calendar, "dated", is at the
 // end of the line, or below it if there is no room. A name that is too long gets slightly
 // smaller letters if that saves a line. Only a word that is longer than a whole line in the
 // smallest letters is cut.
 const leading=rtl?1.4:1.27;
 function entry(e,{x=0,room,size,bold,least,below,dated,aged=below===undefined,squeeze=.86}){
  const {name}=e.person,age=showAges&&aged?(rtl?'، ':', ')+num(e.turns):'',behind=measure(age,1),words=name.split(' '),wide=text=>measure(text,1,bold);
  const longest=Math.max(...words.map(wide)),whole=wide(name)+behind,last=Math.max(longest,wide(words.at(-1))+behind);
  const letter=whole*size<=room?size:[whole,last].map(n=>room/n).find(n=>n<size&&n>=Math.max(least,size*squeeze))??Math.max(least,Math.min(size,room/longest));
  const lines=wrap(name,room,letter,measure,bold),end=lines.at(-1),space=end.lastIndexOf(' ');
  // The age does not stand alone in a line: the last word goes there with it.
  if(age&&(wide(end)+behind)*letter>room+.01&&space>0)lines.splice(-1,1,end.slice(0,space),end.slice(space+1));
  const rows=lines.map((text,i)=>({text:own(text),x,y:letter*(1+i*leading),width:room,size:letter,bold}));let y=rows.at(-1).y;
  const more=(text,x,size,look)=>rows.push({text,x,y,width:room+1,size,tone:'muted',...look});let used=wide(lines.at(-1))*letter;
  if(age&&used+behind*letter<=room+.5){more(age,x+used,letter);used+=behind*letter}
  else if(age){y+=letter*leading;more(num(e.turns),x,letter);used=measure(num(e.turns),letter)}
  const small=Math.max(Math.min(least,9),letter*.74),broken=y>letter*1.1;
  if(dated&&used+letter*.7+measure(dated,small)<=room)more(dated,x,small,{width:room,align:'end',tone:other});
  else if(dated){y+=small*1.45;more(dated,x,small,{tone:other})}
  if(below)for(const text of wrap(below,room,small,measure)){y+=small*1.45;more(text,x,small)}
  return {rows,end:y,broken,cut:longest*letter>room+.01};
 }

 /* The whole year: small months, where only the days with a birthday have a sign. */

 // One birthday in a list. In a very small family there is a second line, with the date of a
 // Hijri birthday and the age. A larger one ("dates") has the age behind the name, and that date
 // where it finds room. The sign tells by which calendar both are meant. All names of a sheet
 // look equally large: a long one goes on in a second line, and does not get much smaller.
 function inList(e,{wide,size,more,least=8}){
  const x=size*(signs?2.8:1.7),own=more&&e.calendar!==c&&solid(date(e.day,e.calendar,true,locale)),aged=more!=='all',below=aged?'':join([own,showAges&&solid(turningShort(e.turns,'g',locale))]);
  const {rows,end,broken,cut}=entry(e,{x,room:wide-x,size,bold:500,least,below,dated:aged&&own,aged,squeeze:.94});return {rows,broken,cut,height:end+size*(aged?.42:.72)};
 }
 // Draws as many of a list as there is room for, and returns the others.
 function drawList(page,list,{x,y,width:wide,height:high},style,note=true){
  const {size}=style,all=list.map(e=>inList(e,{wide,...style})),room=high+size*.42;let n=0,used=0;
  while(n<all.length&&used+all[n].height<=room)used+=all[n++].height;
  if(note)while(n<all.length&&n&&used+size*1.3>room)used-=all[--n].height;
  list.slice(0,n).forEach((e,i)=>{
   // Several birthdays on one day have its number once, if the signs show where each begins.
   if(!i||!signs||list[i-1].day!==e.day)print(page,num(part(e.day,2)),{x,y:y+size,width:size*1.22,size,bold:true,align:'end',tone:'title'});
   if(signs)put(page,'sign',{x:x+size*2.03,y:y+size*.65,r:size*.42,kind:e.calendar});
   for(const row of all[i].rows)print(page,row.text,{...row,x:x+row.x,y:y+row.y});
   y+=all[i].height;
  });
  if(note&&n<list.length)print(page,tr('and {count} more',{count:num(list.length-n)}),{x:x+size*(signs?2.8:1.7),y:y+size,width:wide,size,tone:'muted'});
  tell(page,list.slice(0,n));return list.slice(n);
 }
 function drawMonth(page,{m,weeks,box:{x,y,width:wide,height:high}},{above,style,across,down,start,tall}){
  const names=alongside(m,false),head=17,r=Math.min(across,down)*.42,plain=Math.min(across*.56,down*.7),marked=[];
  print(page,m.name,{x,y:y+11.5,width:wide,size:tall,bold:true,tone:'title'});
  print(page,names,{x,y:y+11,width:wide,size:fit(names,wide-measure(m.name,tall,true)-8,8.75),align:'end',tone:other});
  put(page,'line',{x,y:y+head,width:wide});
  for(let i=0;i<7;i++)print(page,weekday(m.first-m.offset+i,locale,'narrow'),{x:x+i*across,y:y+head+10,width:across,size:7.5,align:'center',tone:'muted'});
  for(let i=0;i<m.days;i++){
   const day=m.first+i,slot=m.offset+i,kind=kindOf(day),spot={x:x+(slot%7+.5)*across,y:y+head+13+(Math.floor(slot/7)+.5)*down,r};
   const size=kind?r*1.45:plain,text=[num(i+1),{x:spot.x-across/2,y:spot.y+size*.36,width:across,size,align:'center'}];
   if(kind)marked.push([{...spot,kind,around:true},text]);else print(page,...text);
  }
  // The days with a birthday come last, because their rays reach over the days beside them.
  for(const [sign,[digits,place]] of marked){put(page,'sign',sign);print(page,digits,{...place,bold:true,tone:'title'})}
  const under=above?head+13+weeks*down+7:head+4;
  return drawList(page,m.list,{x:x+start,y:y+under,width:wide-start,height:high-under},style);
 }
 // How the months stand on a sheet: twelve as long as the names can be read, or six or four
 // for a larger family, so that every name stays beside its month. "most" and "least" are the
 // sizes of the names, "steps" the heights of a week, "second" what else may stand with a name.
 const shapes=[
  {columns:4,rows:3,above:true,most:13.5,least:10.5,steps:[18.5,17.5,16.5,15.5,14.5,13.5,12.8],second:['all','dates']},
  {columns:3,rows:4,most:11,least:8.75,steps:[14.6,14,13.4],stretch:1,second:['dates']},
  {columns:2,rows:3,downwards:true,most:11.5,least:8.75,steps:[16.5,15.5,14.5,13.5,12.8],stretch:1.25},
  {columns:4,rows:1,above:true,most:11.5,least:8.5,steps:[17.5,16.5,15.5,14.5,13.5]}];
 // Where the months of one sheet stand and how large everything on it is, or nothing if the
 // names have no room. "anyway" takes the smallest letters, and the last names go on elsewhere.
 function arrange(list,{columns,rows,above,downwards,most,least,steps,stretch,second=[]},box,anyway){
  const gapX=16,gapY=11,wide=(box.width-(columns-1)*gapX)/columns,room=box.height-(rows-1)*gapY;
  const places=list.map((_,i)=>downwards?[Math.floor(i/rows),i%rows]:[i%columns,Math.floor(i/columns)]);
  // Months beside each other are equally high. Where a column is a quarter of the year, every
  // month takes what it needs.
  const weeks=list.map((m,i)=>downwards?m.weeks:Math.max(...list.filter((_,k)=>places[k][1]===places[i][1]).map(m=>m.weeks)));
  const stacks=needs=>downwards?Array.from({length:columns},(_,i)=>needs.slice(i*rows,(i+1)*rows)):[Array.from({length:rows},(_,i)=>Math.max(...needs.slice(i*columns,(i+1)*columns)))];
  // The names of the months are as large as those of the other calendar beside them allow.
  const tall=Math.min(...list.map(m=>fit(m.name,wide-8-measure(alongside(m,false),8),14,true)));
  let tries=[];for(let size=most;size>=least;size-=.25)for(const down of steps)tries.push({size,down,across:above?wide/7:down*stretch,good:size+down*.45});
  tries.sort((a,b)=>b.good-a.good);if(anyway)tries=tries.slice(-1);
  // The best sheet has large letters, large days and few names that need a second line.
  for(const more of anyway?[undefined]:[...second,undefined]){
   const known=new Map();let best;
   for(const {size,down,across,good} of tries){
    if(best&&best.good>=good)break;
    const start=above?0:7*across+11,style={wide:wide-start,size,more};if(style.wide<size*7.5||more==='all'&&(size<12.5||down<15)||more&&size<(above?11:10))continue;
    const stand=names=>stacks(list.map((m,i)=>{const days=31+weeks[i]*down,high=names(m,i);return above?days+(high&&6+high):Math.max(days,21+high)}));
    const fits=all=>anyway||all.every(stack=>total(stack)<=room);
    // A quick look first: most sizes are far too large for a large family.
    if(!fits(stand(m=>m.list.length*size*1.4)))continue;
    const key=size+' '+style.wide;if(!known.has(key))known.set(key,list.map(m=>m.list.map(e=>inList(e,style))));
    const names=known.get(key),needs=stand((_,i)=>total(names[i].map(e=>e.height)));if(!fits(needs))continue;
    const all=names.flat(),broken=more==='all'?0:all.filter(e=>e.broken).length/Math.max(1,all.length),mark=good-10*Math.max(0,broken-.12);
    if(best&&best.good>=mark)continue;
    const heights=needs.map(stack=>share(stack,room));
    best={good:mark,names:all,above,style,across,down,start,tall,months:list.map((m,i)=>{
     const [column,row]=places[i],stack=heights[downwards?column:0];
     return {m,weeks:weeks[i],box:{x:box.x+column*(wide+gapX),y:box.y+total(stack.slice(0,row))+row*gapY,width:wide,height:stack[row]}};
    })};
   }
   if(best)return best;
  }
 }
 // The sheets of a year beside a window of this width, or nothing if they are more than "most".
 function sheetsBeside(wide,most=12){
  const box={x:margin+wide+gutter,y:top,width:inner-wide-gutter,height:bottom-top};
  for(const shape of shapes){
   const n=shape.columns*shape.rows,final=shape===shapes.at(-1),sheets=[];if(12/n>most)return;
   for(let i=0;i<12;i+=n){
    const list=twelve.slice(i,i+n),plan=arrange(list,shape,box)??(final&&arrange(list,shape,box,true));
    if(plan)sheets.push(plan);else break;
   }
   if(sheets.length===12/n)return sheets;
  }
 }
 function wholeYear(){
  // The window is as wide as its card needs it. That is the largest card that costs the months
  // nothing: no second sheet, no lost dates or words beside the names, and no name that is cut
  // or has clearly smaller letters. If every card costs a sheet, those dates and words or a whole
  // name, or if the code is very large, it has a page of its own.
  const bare=sheetsBeside(side),away=events.some(e=>e.calendar!==c),later=[];
  const says=([{style:{more}}])=>(more&&away?1:0)+(more==='all'&&showAges?1:0);
  // The names of all sheets are in the order of the months, so each one meets itself.
  const names=sheets=>sheets.flatMap(sheet=>sheet.names),before=names(bare);
  const loss=sheets=>Math.max(2*(says(bare)-says(sheets)),...sheets.map((sheet,i)=>sheet.good<bare[i].good-1.5?1:0),
   ...names(sheets).map((name,i)=>name.cut&&!before[i].cut?2:name.rows[0].size<before[i].rows[0].size-1.5?1:0));
  let sheets=bare,wide=side,card=null,least=2;
  for(let next=cardFor(link,150);next&&least;next=cardFor(link,next.size-9)){
   const room=Math.max(side,next.size+17),tried=room>side?sheetsBeside(room,bare.length):bare,lost=tried?loss(tried):2;if(lost<least){least=lost;sheets=tried;card=next;wide=room}
  }
  sheets.forEach((plan,i)=>{
   const list=plan.months.map(({m})=>m),span=sheets.length>1?list[0].name+' – '+list.at(-1).name:'';
   const page=makePage(calendarTitle+(span?' — '+span:''),count(total(list.map(m=>m.list.length))));
   nightWindow(page,{wide,span,card:!i&&card});
   for(const place of plan.months){const rest=drawMonth(page,place,plan);if(rest.length)later.push([rest,place.m.name+' '+yearName(year,c,locale)])}
  });
  for(const [list,title] of later)continued(list,title);
  if(!card)codePage();
 }

 /* One month on a sheet, to be read from a few steps away. */

 // In the band above a month there is room for a small code.
 const beside=layout==='monthly'?cardFor(link,118):null;
 const bandHigh=beside?beside.size+16:76,bandWide=inner,codeWide=beside?beside.size+92:0,grown=Math.min(1.25,bandHigh/76);
 // The night above a month: its moons from the first day to the last, and a star for every birthday.
 function band(page,m,below){
  const text=margin+20,base=top+bandHigh/2+(rtl?1:4),when=yearName(year,c,locale),size=fit(m.name+' '+when,335,33*Math.sqrt(grown),true),long=measure(m.name,size,true)+size*.28;
  const sun=bandWide-codeWide-60,from=text+Math.max(long+measure(when,size),measure(below,12.5*Math.sqrt(grown)))+34,to=margin+sun-78,arc=beside?margin+bandWide-codeWide-26:to;
  put(page,'night',{x:margin,y:top,width:bandWide,height:bandHigh,sun,quiet:[[0,0,from-margin,bandHigh],[bandWide-codeWide,0,codeWide,bandHigh]]});
  print(page,m.name,{x:text,y:base,width:long,size,bold:true,tone:'cream'});
  print(page,when,{x:text+long,y:base,width:200,size,tone:'gold'});
  print(page,below,{x:text,y:base+(rtl?23:20)*Math.sqrt(grown),width:335,size:12.5*Math.sqrt(grown),tone:'haze'});
  // Beside a code the band is higher, and the moons pass above the house and the sun.
  const n=Math.max(4,Math.min(11,Math.round((arc-from)/27)));
  for(let i=0;i<n;i++){
   const at=i/(n-1),day=hijriDay(m.first+Math.round(at*(m.days-1)));
   put(page,'phase',{x:from+at*(arc-from),y:top+(39-17*Math.sin(Math.PI*at))*grown,r:(3.2+4.2*light(day))*grown,day,night:true});
  }
  if(m.list.length)stars(page,m.list.length,{x:from,y:top+49*grown,width:to-from-6,height:bandHigh-49*grown-16});
  if(!beside)return;
  putCode(page,beside,margin+bandWide-8-beside.size,top+8);page.text.push(invitation);
  wrap(invitation,72,10.5,measure,500).forEach((line,i,{length})=>print(page,line,{x:margin+bandWide-codeWide,y:top+bandHigh/2+4+(i-(length-1)/2)*15,width:76,size:10.5,bold:500,align:'end',tone:'cream'}));
 }
 // The birthdays of a day, all in letters of one size. Where a day has both kinds, every name
 // has its sign.
 const between=({size,roomy})=>size*(roomy?.62:.45);
 function inDay({list,kind},style,wide){
  const x=kind==='gh'?15:0,all=(size,squeeze)=>list.map(e=>{
   const {rows,end}=entry(e,{x,room:wide-x,size,bold:true,least:10,squeeze,below:showAges?style.roomy?turningShort(e.turns,'g',locale):undefined:''});
   return {rows,height:end+between(style)};
  });
  const free=all(style.size),size=Math.min(...free.map(({rows})=>rows[0].size));
  return size<style.size&&size>=style.size*.86?all(size,1):free;
 }
 function oneMonth(m){
  const title=m.name+' '+yearName(year,c,locale),below=alongside(m),page=makePage(title,below,m.list.length?count(m.list.length):tr('No birthdays this month'));band(page,m,below);
  const gap=3.5,across=(inner+gap)/7,wide=across-gap,pad=8,room=wide-2*pad+3,head=33;
  const first=top+bandHigh+24,deep=bottom-first-(m.weeks-1)*gap,even=deep/m.weeks;
  const days=Array.from({length:m.days},(_,i)=>{const day=m.first+i,slot=m.offset+i;return {i,day,list:byDay.get(day)??[],kind:kindOf(day),column:slot%7,week:Math.floor(slot/7)}});
  // Five points stay free below the last line of a day.
  const under=style=>5-between(style),needOf=(d,style)=>head+under(style)+total(inDay(d,style,room).map(e=>e.height));
  // Letters as large as they can be without making one week much higher than the others. In a
  // full month the age stands behind the name.
  const fullest=Math.max(...days.map(d=>d.list.length));let style,needs;
  search:for(const [roomy,most,least] of [[true,16,12.5],[false,14,10]])for(let size=most;size>=least;size-=.5){
   const limit=even*(1+(16.5-size)*.22);style={size,roomy};
   // A quick look first: this is the least that so many names need.
   if(size>10&&head+under(style)+fullest*size*(roomy&&showAges?2:1.15)>limit)continue;
   needs=Array.from({length:m.weeks},(_,week)=>Math.max(Math.min(roomy?54:40,even),...days.filter(d=>d.week===week&&d.kind).map(d=>needOf(d,style))));
   if(total(needs)<=deep&&Math.max(...needs)<=limit)break search;
  }
  const heights=share(needs,deep),start=week=>first+total(heights.slice(0,week))+week*gap;let later=[];
  for(let i=0;i<7;i++)print(page,weekday(m.first-m.offset+i,locale),{x:margin+i*across,y:first-8,width:wide,size:11.5,bold:500,align:'center',tone:'title'});
  for(const {list,kind,i,day,column,week} of days){
   const x=margin+column*across,y=start(week),high=heights[week];put(page,'box',{x,y,width:wide,height:high,kind});
   if(kind)put(page,'sign',{x:x+19,y:y+18,r:10.2,kind,around:true});
   print(page,num(i+1),kind?{x:x+4,y:y+22.8,width:30,size:13.5,bold:true,align:'center',tone:'title'}:{x:x+pad,y:y+21,width:40,size:18,bold:true,tone:'title'});
   // The moon stands beside the day of the Hijri month, whichever of the two numbers that is.
   const [,month,number]=calendars[other].parts(day),name=months(other,locale)[month-1],after=kind?36:pad+4+measure(num(i+1),18,true),free=wide-after-25;
   put(page,'phase',{x:x+(c==='h'?after+7:wide-14.5),y:y+14.5,r:6.5,day:hijriDay(day)});
   // The name of the month stands beside its first day, and wherever this is the own date of a
   // birthday. If that is too narrow it stands below.
   const begins=!i||number===1||!!kind?.includes(other),long=num(number)+' '+name,line=begins&&measure(long,9.5,500)<=free,look={bold:500,align:'end',tone:other};
   print(page,line?long:num(number),{x:x+after+(c==='h'?17:0),y:y+18.1,width:free,size:line?9.5:10.5,...look});
   if(begins&&!line)print(page,name,{x:x+36,y:y+30,width:wide-36-pad,size:9,...look});
   const all=inDay({list,kind},style,room);let n=0,at=head;
   while(n<all.length&&at+all[n].height+under(style)<=high+.1)at+=all[n++].height;
   while(n<all.length&&n&&at+16>high)at-=all[--n].height;
   if(n<all.length)print(page,tr('and {count} more',{count:num(all.length-n)}),{x:x+pad,y:y+at+11,width:room,size:10,tone:'muted'});
   at=y+head;
   for(const [k,{rows,height:tall}] of all.slice(0,n).entries()){
    if(kind==='gh')put(page,'sign',{x:x+pad+4.4,y:at+rows[0].size*.66,r:4,kind:list[k].calendar});
    for(const row of rows)print(page,row.text,{...row,x:x+pad+row.x,y:at+row.y});
    at+=tall;
   }
   tell(page,list.slice(0,n));later.push(...list.slice(n));
  }
  // The days before the first and after the last are a quiet piece of sky. In a full month it
  // takes the names that found no room in their day.
  const past=(m.offset+m.days)%7;
  for(const [column,span,week] of [[0,m.offset,0],[past,(7-past)%7,m.weeks-1]])if(span){
   const box={x:margin+column*across,y:start(week),width:span*across-gap,height:heights[week]},n=Math.max(1,Math.floor(box.width/150)),each=(box.width-12)/n;
   put(page,'box',{...box,sky:true,names:later.length>0});
   for(let i=0;i<n&&later.length;i++)later=drawList(page,later,{x:box.x+12+i*each,y:box.y+7,width:each-12,height:box.height-14},{size:10,least:10},false);
  }
  if(later.length)continued(later,title);
 }

 // Whoever found no room at all stands on a page that follows. Every month has its own, because
 // the days in the list have no month beside them.
 function continued(list,title){
  const x=margin+side+gutter,wide=inner-side-gutter,each=(wide-32)/3;
  while(list.length){
   const page=makePage(title,tr('Continued'));nightWindow(page);put(page,'line',{x,y:top+25,width:wide});
   print(page,title,{x,y:top+16,width:wide,size:20,bold:true,tone:'title'});print(page,tr('Continued'),{x,y:top+16,width:wide,size:11,align:'end',tone:'muted'});
   for(let i=0;i<3&&list.length;i++)list=drawList(page,list,{x:x+i*(each+16),y:top+36,width:each,height:bottom-top-36},{size:11},false);
  }
 }
 // A large code has a page of its own at the end: the same window, but open and bright.
 function codePage(){
  const wide=350,big=cardFor(link,270);if(!big)return;
  const page=makePage(invitation),x=margin+side+gutter+(inner-side-gutter-wide)/2,middle=x+wide/2;let y=top+110;
  const block=(text,room,size,step,look)=>{for(const line of wrap(text,room,size,measure,look.bold)){print(page,line,{x,y,width:wide,size,align:'center',...look});y+=step}};
  nightWindow(page);put(page,'frame',{x,y:top,width:wide,height:bottom-top});moonArch(page,middle,top+wide/2+4,wide/2-27,11);
  block(invitation,205,27,34,{bold:true,tone:'title'});
  // The code stands in the middle between the words above and below it.
  const words=[tr('Point your phone’s camera at the code.'),tr('You will see everyone’s age and the next birthday, in both calendars.')],lines=words.flatMap(text=>wrap(text,290,13,measure)),low=bottom-24-lines.length*19;
  putCode(page,big,middle-big.size/2,(y-24+low-big.size)/2);y=low+13;for(const text of words){block(text,290,13,19,{tone:'muted'});page.text.push(text)}
 }

 if(layout==='annual')wholeYear();else{twelve.forEach(oneMonth);if(!beside)codePage()}
 // The name of the app and, where both kinds of birthdays are shown, what their signs mean.
 pages.forEach((page,i)=>{
  const y=height-20;let x=width-margin;
  print(page,join([tr('Made with Aam'),pages.length>1&&tr('Page {page} of {total}',{page:num(i+1),total:num(pages.length)})]),{x:margin,y,width:200,size:8,tone:'muted'});
  if(!page.events.length)return;
  if(signs)for(const [kind,key] of [['h','Hijri birthday'],['g','Gregorian birthday']]){
   const text=tr(key+(showAges?' and age':'')),wide=measure(text,9);
   x-=wide;print(page,text,{x,y,width:wide+1,size:9});x-=11;put(page,'sign',{x,y:y-3.1,r:4,kind});x-=20;
  }else if(birthdays==='h'&&showAges)print(page,tr('Ages in Hijri years'),{x:x-200,y,width:200,size:9,align:'end',tone:'muted'});
 });
 return {locale,title:calendarTitle,events,pages,name:'aam-birthdays-'+year+(c==='h'?'-hijri':'')};
}

// A picture to send for a birthday: a night with the moon of the day the person was
// born. It has only the date that is being celebrated.
export function createCardDocument(event,{locale='en',showAges=false}={},measure=estimate){
 const width=540,height=540,x=50,inner=width-2*x,tr=(key,values)=>t(key,values,locale);
 const name=cleanName(event.person.name)||tr('Unnamed'),day=date(event.day,event.calendar,false,locale);
 const [wish,age='']=cardWords(showAges?event.turns:0,event.calendar,locale);
 const page={width,height,title:name,locale,card:true,ops:[],events:[event],text:[wish,...(age?[age]:[]),day]};
 const centred=(text,y,size,style)=>write(page,text,{x,y,width:inner,size,align:'center',...style});
 // Everything is centred as one block. A very long name gets smaller letters
 // rather than running into the edge, so every name can have a card.
 const plan=size=>{const lines=wrap(name,inner,size,measure,true);return {size,lines,height:232+(lines.length-1)*size*1.45+(age?44:0)}};
 const block=[40,32,25].map(plan).find(b=>b.height<=height-120)||plan(21);
 let y=Math.max(24,Math.round((height-28-block.height)/2));
 if(y>=30)page.ops.push({type:'moon',x:width/2,y:y+48,r:46,day:calendars.h.parts(event.person.day)[2]});
 y+=146;centred(wish,y,30,{bold:true});
 y+=24+block.size;for(const line of block.lines){centred(own(line),y,block.size,{bold:true,tone:'title'});y+=block.size*1.45}
 y-=block.size*1.45;
 if(age){y+=44;centred(age,y,26)}
 centred(day,y+46,22,{tone:'muted'});
 return {locale,title:name,events:[event],pages:[page],name:'aam-birthday-'+new Date(event.day*86400000).toISOString().slice(0,10)};
}

// Uses the app's own typeface, which is already on the device. If it cannot be
// loaded, the device's typeface takes over: printing never stops because of it.
export function loadExportFonts(){
 return Promise.race([Promise.allSettled([400,500,600].map(weight=>document.fonts.load(weight+' 16px "App Plex"'))),new Promise(resolve=>setTimeout(resolve,4000))]);
}
// A quiet night: the light comes from the moon, with a few small stars.
function drawNight(ctx,{width,height}){
 const night=ctx.createLinearGradient(0,0,0,height);night.addColorStop(0,'#2a1f3e');night.addColorStop(1,'#54437a');
 ctx.fillStyle=night;ctx.fillRect(0,0,width,height);
 ctx.fillStyle='#f7f0ff';
 for(const [x,y,r] of [[62,74,1.6],[118,152,1],[86,300,1.2],[44,418,1.6],[150,478,1],[212,44,1],[338,60,1.4],[432,112,1],[486,60,1.7],[472,232,1.2],[508,356,1],[424,468,1.5],[330,506,1]]){ctx.globalAlpha=r/2;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
 ctx.globalAlpha=1;
}
function drawMoon(ctx,{x,y,r,day}){
 ctx.save();ctx.translate(x,y);
 const glow=ctx.createRadialGradient(0,0,r*.7,0,0,r*2.1);glow.addColorStop(0,'#fbf3e23d');glow.addColorStop(1,'#fbf3e200');
 ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,r*2.1,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#6b5a90';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#fbf3e2';ctx.fill(new Path2D(moonPath(day,r)));ctx.restore();
}
// What stands on the paper of the calendar. Each is drawn from its own corner or middle.
const disc=(ctx,r,fill,x=0,y=0)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()};
const outline=(w,h,round,foot=round)=>new Path2D(`M0 ${round}A${round} ${round} 0 0 1 ${round} 0H${w-round}A${round} ${round} 0 0 1 ${w} ${round}V${h-foot}A${foot} ${foot} 0 0 1 ${w-foot} ${h}H${foot}A${foot} ${foot} 0 0 1 0 ${h-foot}Z`);
const edge=(ctx,path,colour,line)=>{ctx.strokeStyle=colour;ctx.lineWidth=line;ctx.stroke(path)};
function rays(ctx,r,n,from,to,colour,line){
 ctx.beginPath();for(let i=0;i<n;i++){const a=i/n*Math.PI*2,x=Math.cos(a)*r,y=Math.sin(a)*r;ctx.moveTo(x*from,y*from);ctx.lineTo(x*to,y*to)}
 ctx.strokeStyle=colour;ctx.lineWidth=line;ctx.lineCap='round';ctx.stroke();
}
// A sun for a Gregorian birthday, a crescent for a Hijri one, and the sun in the crescent,
// as in the app's icon, for both. "around" leaves room in them for the number of the day.
function drawSign(ctx,{r,kind,around}){
 const sun=kind.includes('g'),moon=kind.includes('h');
 if(!around){
  if(sun){rays(ctx,r,8,.86,1.2,'#c98a28',r*.24);disc(ctx,r*.58,'#d9992f')}
  else{ctx.translate(-r*.12,r*.12);ctx.fillStyle='#2c6955';ctx.fill(crescent(r*1.02,r*.84,r*.56))}
  return;
 }
 if(sun)rays(ctx,r,12,1.18,1.33,'#d08f2c',r*.14);
 disc(ctx,r,sun?'#f2c27a':'#ffffff');if(sun){ctx.lineWidth=r*.09;ctx.stroke()}
 if(moon){const d=r*.4;ctx.translate(-d*Math.SQRT1_2,d*Math.SQRT1_2);ctx.fillStyle='#2c6955';ctx.fill(crescent(r*1.16,r*1.01,d))}
}
// The moon of a day. On white paper it needs an edge.
function drawPhase(ctx,{r,day,night}){
 disc(ctx,r,'#6b5a90');ctx.fillStyle='#fbf3e2';ctx.fill(new Path2D(moonPath(day,r)));
 if(!night){ctx.strokeStyle='#6b5a90';ctx.lineWidth=.6;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}
}
function drawStar(ctx,{r,tilt,colour='#f2c27a'}){
 ctx.rotate(tilt);ctx.beginPath();for(let i=0;i<10;i++){const a=(i/5-.5)*Math.PI,k=i%2?r*.48:r;ctx.lineTo(Math.cos(a)*k,Math.sin(a)*k)}
 ctx.closePath();ctx.fillStyle=ctx.strokeStyle=colour;ctx.lineWidth=r*.18;ctx.lineJoin='round';ctx.fill();ctx.stroke();
}
// The night above and, below it, the sun that comes up behind the house of the family. In
// the "quiet" places there are words, and no small star that could be taken for a dot of them.
function drawWindow(ctx,{width:w,height:deep,arch,sun=w*.7,ground=0,quiet},mirrored){
 const h=deep-ground,round=arch?w/2:14,sky=arch?ctx.createLinearGradient(0,0,0,h):ctx.createRadialGradient(sun,h,0,sun,h,h*3.4),random=dice(5);
 for(const [at,colour] of [[0,'#2a1f3e'],[.55,'#443561'],[.78,'#7a5b86'],[.92,'#c98f86'],[1,'#efbd8a']])sky.addColorStop(arch?at:1-at,colour);
 if(mirrored){ctx.translate(w,0);ctx.scale(-1,1)}
 ctx.save();ctx.clip(outline(w,deep,round,12));ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 for(let i=0;i<w*h/1100;i++){
  const x=random()*w,y=random()*h*.8,r=.35+random()*.5,seen=.3+random()*.5;
  if(quiet.some(([left,up,wide,high])=>x>left&&x<left+wide&&y>up&&y<up+high))continue;
  ctx.globalAlpha=seen;disc(ctx,r,'#f7f0ff',x,y);
 }
 ctx.globalAlpha=1;
 const r=arch?15:14,land=(colour,d)=>{ctx.fillStyle=colour;ctx.fill(new Path2D(d+`V${deep}H0Z`))};
 ctx.save();ctx.translate(sun,h-(arch?42:25));rays(ctx,r,16,1.28,1.62,'#f2c27a',1.5);disc(ctx,r,'#f2c27a');ctx.restore();
 if(arch){
  land('#5c4679',`M0 ${h-36}C${w*.2} ${h-54} ${w*.45} ${h-52} ${w*.64} ${h-38}S${w*.9} ${h-34} ${w} ${h-44}`);
  land('#3b2d58',`M0 ${h-20}C${w*.25} ${h-14} ${w*.42} ${h-22} ${w*.62} ${h-30}S${w*.9} ${h-32} ${w} ${h-24}`);
 }else{
  land('#5c4679',`M0 ${h}H${sun-330}C${sun-220} ${h-4} ${sun-130} ${h-20} ${sun-50} ${h-19}S${sun+40} ${h-12} ${w} ${h-24}`);
  land('#3b2d58',`M0 ${h}H${sun-260}C${sun-170} ${h-2} ${sun-90} ${h-9} ${sun-30} ${h-10}S${sun+60} ${h-15} ${w} ${h-10}`);
 }
 // The house, with light in its two windows and the door.
 ctx.translate(arch?w*.2:sun-66,h-(arch?35:26));ctx.fillStyle='#241a38';ctx.fill(new Path2D('M-3 1L13 -11L29 1L27 3L26 2.4V17H0V2.4L-1 3Z'));
 ctx.fillStyle='#ffdc97';ctx.fillRect(4,4,5,5);ctx.fillRect(17,4,5,5);ctx.fillStyle='#f2c27a';ctx.fillRect(10.4,7.5,5.2,9.5);
 ctx.restore();ctx.translate(5,5);edge(ctx,outline(w-10,deep-10,arch?w/2-5:round-4,8),'#f2c27acc',.7);
}
// The same window by day: only its frame.
function drawFrame(ctx,{width:w,height:h}){
 edge(ctx,outline(w,h,w/2,12),'#54437a',1.4);ctx.translate(5,5);edge(ctx,outline(w-10,h-10,w/2-5,8),'#d9a34a',.8);
}
// A day. If it has both kinds of birthdays, their colours lie beside each other.
function drawBox(ctx,{width:w,height:h,kind,sky,names},mirrored){
 const shape=outline(w,h,7),tints={g:['#fef4e0'],h:['#e9f4ef'],gh:['#fef4e0','#e9f4ef']}[kind];
 if(sky){
  ctx.fillStyle='#f7f4fb';ctx.fill(shape);const random=dice(Math.round(w)),n=names?0:Math.round(w*h/1500);
  for(let i=0;i<n;i++){ctx.save();ctx.translate(6+(i+.15+.7*random())*(w-12)/n,h*(.16+.68*random()));drawStar(ctx,{r:1.6+random()*2.4,tilt:random(),colour:'#ddd3ec'});ctx.restore()}
  return;
 }
 if(tints){
  const fill=ctx.createLinearGradient(mirrored?w:0,0,mirrored?0:w,0);tints.forEach((tint,i)=>fill.addColorStop(.3+.4*i,tint));
  ctx.fillStyle=fill;ctx.fill(shape);
 }
 edge(ctx,shape,{g:'#e0ac5c',h:'#6fa592',gh:'#a9a878'}[kind]??colours.calendar.line,tints?1:.6);
}
function drawLine(ctx,{width:w}){ctx.fillStyle=colours.calendar.line;ctx.fillRect(0,0,w,.6)}
// It begins on a whole dot of the canvas, as every square of its code does.
function drawCard(ctx,{x,y,width,code},_,scale){
 const step=width*scale/(code.rows.length+8),edge=Math.round(4*step),wide=Math.round(width*scale);
 ctx.setTransform(1,0,0,1,Math.round(x*scale),Math.round(y*scale));ctx.fillStyle='#ffffff';ctx.fill(outline(wide,wide,7*scale));
 ctx.translate(edge,edge);drawCode(ctx,code,wide-2*edge,INKS);
}
const drawings={night:drawWindow,frame:drawFrame,box:drawBox,line:drawLine,phase:drawPhase,star:drawStar,sign:drawSign,code:drawCard};
export async function renderDocumentPage(page,{scale=300/72,signal}={}){
 const stop=()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError')};
 stop();await loadExportFonts();stop();
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=Math.round(page.width*scale);canvas.height=Math.round(page.height*scale);
 const colour=colours[page.card?'card':'calendar'],rtl=page.locale==='ar';
 // A page can end in the middle of a dot. The paper goes on to the edge, or that dot is grey in a JPEG.
 if(!page.card){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height)}
 ctx.scale(scale,scale);if(page.card)drawNight(ctx,page);
 // Without this Chrome rounds the width of every letter, and a line gets wider than its room.
 ctx.textRendering='geometricPrecision';
 ctx.direction=rtl?'rtl':'ltr';ctx.textBaseline='alphabetic';
 for(const op of page.ops){
  if(op.type==='moon')drawMoon(ctx,op);
  else if(drawings[op.type]){ctx.save();ctx.translate(op.x,op.y);drawings[op.type](ctx,op,rtl,scale);ctx.restore()}
  else{
   ctx.font=font(op.size,op.bold);ctx.fillStyle=colour[op.tone||'text'];
   const side=op.align==='center'?'center':(op.align==='end')===rtl?'left':'right';
   ctx.textAlign=side;ctx.fillText(op.text,op.x+(side==='center'?op.width/2:side==='right'?op.width:0),op.y);
  }
 }
 return canvas;
}
export function canvasBlob(canvas,type='image/png'){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image export failed.')),type,.92))}
export async function documentPDF(model,{signal,onProgress=()=>{}}={}){
 await import('./vendor/pdf-lib.min.js');
 const pdf=await globalThis.PDFLib.PDFDocument.create();
 pdf.setTitle(model.title);pdf.setCreator('Aam');pdf.setLanguage(model.locale);
 for(const [i,page] of model.pages.entries()){
  onProgress(i+1,model.pages.length);
  // A JPEG goes into the file as it is. A PNG is unpacked and packed again, which takes a
  // phone half a minute for twelve pages, and much of its memory.
  const canvas=await renderDocumentPage(page,{signal}),picture=await pdf.embedJpg(await (await canvasBlob(canvas,'image/jpeg')).arrayBuffer());
  pdf.addPage([page.width,page.height]).drawImage(picture,{x:0,y:0,width:page.width,height:page.height});
  // Give the memory back, and let the page show its progress.
  canvas.width=canvas.height=1;await new Promise(resolve=>setTimeout(resolve,0));
 }
 if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
