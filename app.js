import './style.css';
import { cards } from './co2-cards.js';
import { showResult } from './game-result.js';
import { revealScreen } from './screen-motion.js';

const result = document.querySelector('#game-result');
const home = document.querySelector('#home');
const studio = document.querySelector('#studio');
const comparison = document.querySelector('#comparison-game');
const duel = document.querySelector('#showdown');
let initialized = false;

function showScreen() {
  const hash = location.hash;
  const higher = hash === '#higher-lower';
  const showdown = hash === '#boxen-duell';
  const resultMode=/^#ergebnis-(higher|duel)$/.exec(hash)?.[1];
  const review=/^#box-(higher|duel)-(.+)$/.exec(hash);
  const card=review&&cards.find(item=>item.id===review[2]);
  result.hidden=!resultMode;
  duel.hidden = !showdown;
  comparison.hidden = !higher;
  home.hidden = hash === '#animation' || higher || showdown || !!resultMode || !!card;
  studio.hidden = hash !== '#animation' && !card;
  if (!studio.hidden) {
    const canvas=studio.querySelector('canvas');
    canvas.inert=!!card;
    if(!card) canvas.focus({preventScroll:true});
    const assets=card?import('./review-assets.js').then(module=>module.loadReview(card)):null;
    Promise.all([import('./main.js'),assets]).then(([module,model])=>{
      if(location.hash!==hash) return;
      module.setStudioReview(card,model,card?'#ergebnis-'+review[1]:undefined);
      canvas.inert=false;
      canvas.focus({preventScroll:true});
      revealScreen(studio);
    }).catch(() => {
      document.querySelector('#status').textContent = 'Die Box-Animation konnte nicht geladen werden.';
    });
  } else if (resultMode) {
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




