const type1 = [
  [49,'metal'], [52,'metal'], [53,'holo-dark'], [54,'holo-light'],
  [55,'metal'], [56,'metal'], [58,'metal'], [59,'metal'],
  [60,'metal'], [61,'metal'], [62,'holo-dark'], [63,'holo-light']
];
const type2 = [
  [64,'matte','#eeeeee'], [65,'matte','#eeeeee'],
  [66,'matte','#eeeeee'], [67,'matte','#eeeeee'],
  [68,'matte','#3f2e22'], [69,'matte','#eeeeee'],
  [71,'matte','#faf0e2'], [72,'matte','#faf0e2'],
  [74,'matte','#f17c22'], [75,'matte','#faf0e2'],
  [76,'matte','#faf0e2'], [77,'metal'],
  [78,'matte','#1b1b1b'], [79,'holo-dark'], [80,'holo-light'],
  [81,'metal'], [82,'matte','#1b1b1b']
];

const type3 = Array.from({length:8},(_, index) => [83+index,'frosted']);

export const designs = [type1,type2,type3].flatMap((group,index) => group.map(([frame,finish,color]) => ({
  name:'Frame '+frame,
  frame,
  type:index+1,
  front:import.meta.env.BASE_URL+'designs/type-'+(index+1)+'/frame-'+frame+'.png',
  embossed:frame === 52 || frame === 56,
  foilOnlyTitle:frame === 79 || frame === 80,
  finish,
  color
})));

