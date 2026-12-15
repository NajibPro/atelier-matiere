function selectRegion(pixels, w, h, start, threshold) {
  // Étape 2 : renvoyer un Uint8Array binaire de taille w*h.
  const mask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  const s = start * 4;
  const r0 = pixels[s], g0 = pixels[s + 1], b0 = pixels[s + 2];

  const t2 = threshold * threshold;
  const similar = (p) => {
    const i = p * 4;
    const dr = pixels[i] - r0, dg = pixels[i + 1] - g0, db = pixels[i + 2] - b0;
    return dr * dr + dg * dg + db * db <= t2;
  };

  const visit = (n) => {
    if (!mask[n] && similar(n)) {
      mask[n] = 1;
      queue[tail++] = n;
    }
  };

  mask[start] = 1;
  queue[tail++] = start;

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    if (x > 0)     visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w)    visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }
  return mask;
}

function composite(source, candidate, mask) {
  // Étape 3 : conserver la source hors du masque.
  const out = new Uint8ClampedArray(source);
  for (let p = 0; p < mask.length; p++) {
    if (mask[p] === 1) {
      const i = p * 4;
      out[i]     = candidate[i];
      out[i + 1] = candidate[i + 1];
      out[i + 2] = candidate[i + 2];
      // out[i + 3] n'est pas modifié : on garde l'alpha de la source
    }
  }
  return out;
}

function overlap(predicted, expected) {
  // Étape 4 : calculer intersection / union.
  let inter = 0, union = 0;
  for (let i = 0; i < predicted.length; i++) {
    const a = predicted[i] === 1;
    const b = expected[i] === 1;
    if (a && b) inter++;
    if (a || b) union++;
  }
  return union === 0 ? 1 : inter / union;
}
