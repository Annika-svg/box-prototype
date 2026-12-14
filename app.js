import './style.css';
import { cards } from './co2-cards.js';
import { showResult } from './game-result.js';

const result = document.querySelector('#game-result');
const player = document.querySelector('#morph-player');
const navigation = document.querySelector('#morph-nav');
const comparison = document.querySelector('#comparison-game');

let comparisonGame;
async function showScreen() {
  const card = cards.find(item => location.hash === '#box-higher-' + item.id);
  const results = location.hash === '#ergebnis-higher';
  result.hidden = !results;
  if (!comparison.hidden && (results || card)) comparisonGame?.hideComparison();
  comparison.hidden = results || !!card;
  player.hidden = navigation.hidden = !card;
  if (card) {
    player.src = import.meta.env.BASE_URL + 'morph/' + card.id + '.html';
    player.title = card.measure;
    return;
  }
  player.removeAttribute('src');
  if (results) return showResult();

  if (location.hash !== '#higher-lower') history.replaceState(null, '', '#higher-lower');
  try {
    comparisonGame = await import('./comparison-games.js');
    if (!comparison.hidden) await comparisonGame.showComparison();
  } catch (error) {
    comparison.querySelector('.comparison-error').hidden = false;
    console.error(error);
  }
}

addEventListener('hashchange', showScreen);
showScreen();
