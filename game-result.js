import { cards } from './co2-cards.js';

const results=new Map();
export const modes={higher:{title:'Higher or Lower',route:'#higher-lower'},duel:{title:'Boxen-Duell',route:'#boxen-duell'}};
export const artUrl=card=>import.meta.env.BASE_URL+'higher/'+card.id+'-front.png';

export function finishGame(mode,score) {
  results.set(mode,score);
  location.hash='ergebnis-'+mode;
}

export function showResult(mode) {
  const section=document.querySelector('#game-result');
  const title=section.querySelector('h1');
  title.textContent=modes[mode].title;
  section.querySelector('.result-score').textContent=results.has(mode)?results.get(mode)+' von 3 richtig':'Boxen ansehen';
  section.querySelector('.result-replay').href=modes[mode].route;
  section.querySelector('.result-boxes').replaceChildren(...cards.map(card=>{
    const link=document.createElement('a');
    link.href='#box-'+mode+'-'+card.id;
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
