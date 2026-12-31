// The moon as it looks on a day of the Hijri month, as an outline for SVG and for
// canvas. Its light grows from the right and leaves to the left, as people in the
// northern half of the world see it, so it is never mirrored for Arabic. A month
// begins when the first crescent can be seen, so there is always a little light.
export function moonPath(hijriDay,r){
 const turn=(hijriDay-1)/29.53%1,edge=Math.cos(2*Math.PI*turn),growing=turn<.5,crescent=edge>0;
 const width=(r*Math.min(Math.abs(edge),crescent?.86:1)).toFixed(2);
 return `M0 ${-r}A${r} ${r} 0 0 ${growing?1:0} 0 ${r}A${width} ${r} 0 0 ${crescent===growing?0:1} 0 ${-r}Z`;
}
// What a circle r leaves of a moon R, if it lies d to the upper right.
export function crescent(R,r,d){
 const a=(R*R-r*r+d*d)/(2*d),h=Math.sqrt(R*R-a*a),s=Math.SQRT1_2,tip=k=>(a*s+k*h*s)+' '+(k*h*s-a*s);
 return new Path2D(`M${tip(1)}A${R} ${R} 0 1 1 ${tip(-1)}A${r} ${r} 0 ${a>d?1:0} 0 ${tip(1)}Z`);
}
