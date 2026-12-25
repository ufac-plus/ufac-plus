// A capivara do site oficial (index.html da raiz): a mesma do app, sem as animações secretas.
// Vira assets/capivara.js. Se mudar algo dela, gere de novo, de dentro de iphone/:
//   npx esbuild web/src/demo/site.js --bundle --minify --format=iife --target=safari15 --loader:.png=dataurl --outfile=../assets/capivara.js
import { pedir } from '../lib/capivara.js';
import { montarCapivara } from '../ui/capivara.js';

const demo = document.getElementById('demoCapivara');
const cartao = document.getElementById('capiCartao');
const campo = document.getElementById('capiNome');

// Fora da tela ela não aparece nem gasta bateria.
const alvo = () => {
  const r = demo.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight ? cartao : null;
};
const capivara = montarCapivara(demo, alvo, { nome: campo.value, secretas: false });
campo.addEventListener('input', () => capivara.renomear(campo.value));

demo.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-capi]');
  if (!botao) return;
  // Espaço acima do cartão para o que vem do alto (disco, paraquedas).
  const falta = cartao.getBoundingClientRect().top - 200;
  if (falta < 0) scrollBy({ top: falta, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const c = capivara.estado();
  if (c) pedir(c, botao.dataset.capi);
});
