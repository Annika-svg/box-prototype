import './style.css';
import { cards } from './co2-cards.js';
import { showResult } from './game-result.js';
import { revealScreen } from './screen-motion.js';

const result = document.querySelector('#game-result');
const home = document.querySelector('#home');
const player = document.querySelector('#morph-player');
const navigation = document.querySelector('#morph-nav');
const comparison = document.querySelector('#comparison-game');
const duel = document.querySelector('#showdown');
let initialized = false;

function showScreen() {
  const hash = location.hash;
  const animation = hash === '#animation' || cards.some(card=>hash==='#animation-'+card.id);
  const higher = hash === '#higher-lower';
  const showdown = hash === '#boxen-duell';
  const resultMode=/^#ergebnis-(higher|duel)$/.exec(hash)?.[1];
  const review=/^#box-(higher|duel)-(.+)$/.exec(hash);
  const card=review&&cards.find(item=>item.id===review[2]);
  result.hidden=!resultMode;
  duel.hidden = !showdown;
  comparison.hidden = !higher;
  home.hidden = animation || higher || showdown || !!resultMode || !!card;
  if (animation || card) {
    const current=card || cards.find(item=>hash==='#animation-'+item.id) || cards[0];
    const src=import.meta.env.BASE_URL+'morph/'+current.id+'.html';
    if(player.getAttribute('src')!==src) player.src=src;
    player.title=current.measure;
    player.hidden=navigation.hidden=false;
    const back=navigation.querySelector('a');
    back.href=card?'#ergebnis-'+review[1]:'#';
    back.textContent=card?'Zum Ergebnis':'Start';
    const choices=navigation.querySelector('select');
    choices.hidden=!!card;
    choices.value=current.id;
    choices.onchange=()=>location.hash='animation-'+choices.value;
    initialized=true;
    return;
  }
  player.hidden=navigation.hidden=true;
  player.removeAttribute('src');
  if (resultMode) {
    showResult(resultMode);
  } else if (showdown) {
    import('./duel.js').then(module => module.showDuel()).catch(error => {
      duel.querySelector('.showdown-error').hidden = false;
      console.error(error);
    });
  } else if (higher) {
    import('./comparison-games.js').then(module => {
      if (location.hash === hash) module.showComparison();
    }).catch(error => {
      const errorNote = comparison.querySelector('.comparison-error');
      errorNote.hidden = false;
      console.error(error);
    });
  } else if (initialized) {
    document.querySelector('#home-title').focus({preventScroll:true});
    revealScreen(home);
  }
  initialized = true;
}

addEventListener('hashchange',showScreen);
showScreen();
