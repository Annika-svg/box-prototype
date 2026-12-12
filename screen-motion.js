export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function revealScreen(section) {
  if (!reducedMotion.matches) section.animate([{opacity:0},{opacity:1}],{
    duration:240,easing:'cubic-bezier(.2,.7,.25,1)'
  });
}

