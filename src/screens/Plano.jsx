import { TAMANOS } from '../lib/diseno';

// Un color por grupo, el mismo en el plano y en la lista.
const COLORES = ['#2D5A3D', '#B4553C', '#9A6B1F', '#6B6FA0', '#3F7F86', '#8A4B6B', '#6E7B3A'];
export const colorGrupo = (i) => COLORES[i % COLORES.length];

/** Reparte las macetas por zonas. Arriba, la barandilla o la valla; abajo, la casa. */
export function colocar(conjuntos, W, H, escala) {
  const zonas = { borde: [], casa: [], laterales: [], esquinas: [], centro: [] };
  conjuntos.forEach((c, i) => { for (let n = 0; n < c.repeticiones; n++) zonas[c.zona].push({ i, r: Math.min(24, Math.max(9, (TAMANOS[c.tamano].cm / 200) * escala * 1.7)) }); });
  const sale = []; const m = 6;
  const poner = (x, y, o) => sale.push({ ...o, x: Math.min(W - o.r - m, Math.max(o.r + m, x)), y: Math.min(H - o.r - m, Math.max(o.r + m, y)) });
  const libre = (n, k, a, b) => a + ((k + 0.5) * (b - a)) / n;
  const hayEsquinas = zonas.esquinas.length ? 46 : 0;
  zonas.esquinas.forEach((o, k) => { const v = Math.floor(k / 4) * 34; const [x, y] = [[0, 0], [W, 0], [0, H], [W, H]][k % 4]; poner(x === 0 ? v : W - v, y, o); });
  zonas.borde.forEach((o, k, l) => poner(libre(l.length, k, hayEsquinas, W - hayEsquinas), 0, o));
  // En la pared de la casa se deja libre el paso de la puerta, en el medio.
  const lado = Math.ceil(zonas.casa.length / 2);
  zonas.casa.forEach((o, k) => (k < lado ? poner(libre(lado, k, hayEsquinas, W * 0.36), H, o) : poner(libre(zonas.casa.length - lado, k - lado, W * 0.64, W - hayEsquinas), H, o)));
  zonas.laterales.forEach((o, k, l) => { const n = Math.ceil(l.length / 2); poner(k % 2 ? W : 0, libre(n, Math.floor(k / 2), H * 0.2, H * 0.8), o); });
  zonas.centro.forEach((o, k, l) => poner(libre(l.length, k, W * 0.3, W * 0.7), H / 2, o));
  return sale;
}

export default function Plano({ respuestas: r, propuesta }) {
  const W = 340; const { largo, fondo } = r.medidas;
  const H = Math.round(Math.min(300, Math.max(130, (W * fondo) / largo)));
  const conjuntos = propuesta?.conjuntos || [];
  const macetas = colocar(conjuntos, W, H, W / largo);
  const suelo = propuesta?.suelo; const parte = suelo ? Math.sqrt(Math.min(1, suelo.m2 / (largo * fondo))) : 0;
  const mesa = propuesta && r.uso?.includes('comer') && !conjuntos.some((c) => c.zona === 'centro') && H >= 120;
  const sol = { este: [W + 25, H / 2, 'Sol de mañana'], oeste: [-5, H / 2, 'Sol de tarde'] }[r.sol?.mira];
  const m = (n) => `${String(n).replace('.', ',')} m`;
  return (
    <svg className="dis-plano" viewBox={`-10 -30 ${W + 20} ${H + 62}`} role="img" aria-label={`Plano orientativo de ${m(largo)} por ${m(fondo)}${conjuntos.length ? ` con ${macetas.length} macetas` : ''}`}>
      <defs>
        <pattern id="s-cesped_artificial" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#A9C79A"/><path d="M2 7l1-3M6 4l1-3" stroke="#86AD76" strokeWidth="1.2"/></pattern>
        <pattern id="s-cesped_natural" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#9CC08A"/><path d="M2 7l1-3M6 4l1-3" stroke="#74A062" strokeWidth="1.2"/></pattern>
        <pattern id="s-tarima" width="60" height="12" patternUnits="userSpaceOnUse"><rect width="60" height="12" fill="#D9B98F"/><path d="M0 12h60M30 0v12" stroke="#BF9A6B" strokeWidth="1"/></pattern>
        <pattern id="s-grava" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#DAD6CB"/><g fill="#BDB7A8"><circle cx="3" cy="3" r="1.5"/><circle cx="9" cy="6" r="1.8"/><circle cx="4" cy="10" r="1.3"/></g></pattern>
      </defs>
      <rect width={W} height={H} rx="5" fill="#FFFDF8" stroke="#CFC7B6" strokeWidth="1.5"/>
      {suelo && <rect x={(W * (1 - parte)) / 2} y={(H * (1 - parte)) / 2} width={W * parte} height={H * parte} rx="4" fill={`url(#s-${suelo.tipo})`}/>}
      <path d={`M0 ${H}h${W * 0.42}M${W * 0.58} ${H}h${W * 0.42}`} stroke="#6B5A3A" strokeWidth="5" strokeLinecap="round"/>
      <text x={W / 2} y={H + 22} textAnchor="middle" fontSize="13" fill="#6B5A3A">Casa</text>
      <text x={0} y={-10} fontSize="13" fill="#6B5A3A">{m(largo)} × {m(fondo)}</text>
      {propuesta && sol && <text x={W} y={-10} textAnchor="end" fontSize="13" fill="#6B5A3A">{r.sol.mira === 'este' ? '🌅' : '🌇'} {sol[2]}</text>}
      {mesa && <g><rect x={W / 2 - 27} y={H / 2 - 17} width="54" height="34" rx="6" fill="#EADFC9" stroke="#C9B48E"/>{[-1, 1].flatMap((s) => [-14, 14].map((x) => <rect key={`${s}${x}`} x={W / 2 + x - 7} y={H / 2 + s * 25 - 5} width="14" height="10" rx="4" fill="#EADFC9" stroke="#C9B48E"/>))}</g>}
      {macetas.map((o, k) => (
        <g key={k}>
          <circle cx={o.x} cy={o.y + 2} r={o.r} fill="rgba(0,0,0,0.12)"/>
          <g fill={colorGrupo(o.i)} stroke="#fff" strokeWidth="1.2">
            {[0, 1, 2, 3, 4, 5, 6].map((h) => <circle key={h} cx={o.x + Math.cos((h * 2 * Math.PI) / 7) * o.r * 0.66} cy={o.y + Math.sin((h * 2 * Math.PI) / 7) * o.r * 0.66} r={o.r * 0.42}/>)}
          </g>
          <circle cx={o.x} cy={o.y} r={o.r * 0.7} fill={colorGrupo(o.i)}/>
          <text x={o.x} y={o.y + 4.5} textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff">{o.i + 1}</text>
        </g>
      ))}
    </svg>
  );
}
