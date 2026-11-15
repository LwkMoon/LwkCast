
const $=s=>document.querySelector(s),cv=$('#c'),g=cv.getContext('2d'),vid=$('#v');
let W,H,D;function rs(){D=devicePixelRatio||1;W=innerWidth;H=innerHeight;cv.width=W*D;cv.height=H*D;g.setTransform(D,0,0,D,0,0)}addEventListener('resize',rs);rs();
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches,PM=RM?.35:1;
