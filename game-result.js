import { cards } from './co2-cards.js';

let score;
const artUrl=card=>import.meta.env.BASE_URL+'higher/'+card.id+'-front.png';

export function finishGame(points) {
  score=points;
  location.hash='ergebnis-higher';
}

export function showResult() {
  const section=document.querySelector('#game-result');
  const title=section.querySelector('h1');
  title.textContent='Higher or Lower';
  section.querySelector('.result-score').textContent=score===undefined?'Boxen ansehen':score+' von 3 richtig';
  section.querySelector('.result-boxes').replaceChildren(...cards.map(card=>{
    const link=document.createElement('a');
    link.href='#box-higher-'+card.id;
    link.setAttribute('aria-label',card.measure+' ansehen und öffnen');
    const art=new Image();
    art.src=artUrl(card);
    art.alt='';
    const name=document.createElement('strong');
    name.textContent=card.measure;
    const value=document.createElement('span');
    value.textContent=card.value+' kg CO₂e';
    link.append(art,name,value);
    return link;
  }));
  title.focus({preventScroll:true});
}
