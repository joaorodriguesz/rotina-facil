// Razão de contraste WCAG 2.x (T-004; D-34): luminância relativa e razão (L1 + 0,05) / (L2 + 0,05).
// Fórmula: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio  (sRGB, limiar 0,04045 da definição atual do WCAG 2.2).
const lin = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export function luminance(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`cor inválida: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
