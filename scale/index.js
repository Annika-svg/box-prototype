// Runs inside box-prototype's Vite project, in scale/index.js.
import { projects, normalize } from "virtual:morph";
import { ready } from "../morph.js";
import { stage } from "./stage.js";
import { cue, pairScene } from "./world.js";
import { cards } from "../co2-cards.js";
import settings from "./scale.json";

function slot(card, index) {
  if (!card || !Object.hasOwn(projects, card.id))
    throw new Error("Missing MORPH project for " + card?.id);
  if (!Number.isFinite(card.value) || card.value < 0)
    throw new Error("Invalid CO₂ savings for " + card.id);
  const project = normalize(structuredClone(projects[card.id]));
  return {
    project, name: card.name, weight: card.value, start: index ? "Right" : "Left",
    expression: 0, speed: 1, reaction: 1, distance: 1, bindings: {},
    personality: index ? "Bouncy" : "Curious",
  };
}

export async function mountScale(canvas) {
  await ready;
  const view = stage(canvas);
  const empty = { ...settings, slots: [], waiting: true, cues: [], effects: [] };
  // Goal 1 in the standalone export represents full progress. In game units
  // the largest possible pair defines a full recovery of the environment.
  const goal = settings.goal === 1
    ? cards.map(card => card.value).sort((a,b) => b-a).slice(0,2).reduce((a,b) => a+b,0)
    : settings.goal;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let scene, elapsed, previous, id, finish, stopAt;
  function draw(now) {
    id = undefined;
    if (!scene) return;
    if (previous != null) elapsed += Math.min(.25, (now-previous)/1000);
    previous = now;
    const t = Math.min(elapsed,stopAt);
    view.render(scene,t,t);
    if (t < stopAt) {
      id = requestAnimationFrame(draw);
    } else {
      const done = finish;
      finish = null;
      done?.();
    }
  }
  const resize = new ResizeObserver(() => {
    if (scene && id === undefined) id = requestAnimationFrame(draw);
  });
  resize.observe(canvas);
  function clear() {
    cancelAnimationFrame(id);
    id = previous = scene = finish = null;
  }
  return {
    weigh(left, right, onComplete) {
      clear();
      const slots = [left,right].map(slot);
      scene = pairScene({...empty,slots,goal}, ['West','East'], true);
      const start = .4, jump = .8;
      scene.duration += start+jump;
      scene.cues.forEach(event => event.time += start+jump);
      scene.cues.push(cue(0,'Left',start,jump),cue(1,'Right',start,jump));
      // Stop after the victory and landing, before the export returns both
      // characters to their starting positions. Next round owns the reset.
      stopAt = scene.duration-1.45;
      elapsed = reduced.matches ? stopAt : 0;
      finish = onComplete;
      id = requestAnimationFrame(draw);
    },
    clear,
    dispose() {
      clear();
      resize.disconnect();
      view.dispose();
    },
  };
}
