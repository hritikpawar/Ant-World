import '@fontsource/marcellus/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './ui.css';
import { Stage } from './engine/stage.js';
import { QUALITY } from './engine/quality.js';
import { buildWorld } from './world/layout.js';
import { Game } from './game/game.js';
import { UI } from './game/ui.js';

const q = new URLSearchParams(location.search), root = document.getElementById('ui'), canvas = document.getElementById('view');
root.innerHTML = '<div class="load"><h1>Ant World</h1><i><b></b></i><p>Growing the forest floor</p></div>'; const L = root.firstChild, bar = L.querySelector('b'), msg = L.querySelector('p');
const step = (f, t) => new Promise((r) => { bar.style.width = `${f * 100}%`; if (t) msg.textContent = t; requestAnimationFrame(() => setTimeout(r, 0)); });
function pickQuality(gl) {
  const f = q.get('q'); if (QUALITY[f]) return f; try { const s = JSON.parse(localStorage.getItem('antworld.settings')); if (QUALITY[s?.q]) return s.q; } catch { /* storage unavailable */ }
  let n = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { /* hidden */ } if (/swiftshader|llvmpipe|software/i.test(n)) return 'low'; if (/RTX|RX [679]\d{3}|M[1-9] (Pro|Max|Ultra)/i.test(n)) return 'high'; if (matchMedia('(pointer: coarse)').matches || /Intel|Mali|Adreno|PowerVR/i.test(n)) return /Arc|Iris|Xe|UHD Graphics 7/i.test(n) ? 'medium' : 'low'; return 'medium';
}
async function boot() {
  const test = document.createElement('canvas').getContext('webgl2'); if (!test) throw new Error('This game needs WebGL 2. Try a recent version of Chrome, Edge, Firefox or Safari, with hardware acceleration on.'); const quality = pickQuality(test); test.getExtension('WEBGL_lose_context')?.loseContext();
  await step(0.04, 'Growing the forest floor'); const world = buildWorld(); await step(0.16, 'Digging the nests'); world.home.bake(); await step(0.26); world.rival.bake(); await step(0.34, 'Waking the ants');
  const stage = new Stage(canvas, quality); await stage.load(world, (f) => { bar.style.width = `${34 + f * 40}%`; }); await step(0.76, 'Letting the light in'); stage.resize(innerWidth, innerHeight); while (world.home.dirty.size + world.rival.dirty.size) { stage.terrain.update(null, 30); await step(0.80); }
  const game = new Game(stage, world, canvas); const load = L; root.removeChild(L); new UI(root, game); root.appendChild(load); globalThis.GAME = game; if (q.has('noadapt')) game.noAdapt = true; for (let i = 0; i < 90; i++) game.sim.tick(1 / 30); game.sim.events.length = 0; game.sim.fx.length = 0; await step(0.92); game.setMode('title'); game.frame(0.016); await step(1); game.frame(0.016); load.style.opacity = 0; setTimeout(() => load.remove(), 1300);
  addEventListener('resize', () => stage.resize(innerWidth, innerHeight)); addEventListener('beforeunload', () => game.save()); document.addEventListener('visibilitychange', () => { if (document.hidden && game.mode === 'play') game.pause(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); game.save(); game.lost = true; fail(new Error('The graphics driver restarted. Your colony is saved. Reload the page to go on.')); });
  let last = performance.now(); const loop = (t) => { if (game.lost) return; requestAnimationFrame(loop); const dt = Math.min(0.25, (t - last) / 1000); last = t; game.rawDt = dt; if (!game.hand) game.frame(Math.max(dt, 0.001)); }; requestAnimationFrame(loop); globalThis.READY = 1;
}
function fail(e) { console.error(e); const d = document.createElement('div'); d.className = 'load'; d.style.pointerEvents = 'auto'; const h = document.createElement('h1'), p = document.createElement('p'); h.textContent = 'Ant World'; p.textContent = e.message; d.append(h, p); root.appendChild(d); }
boot().catch(fail);
