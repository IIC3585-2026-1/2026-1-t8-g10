export function normalize(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

export function isCorrect(guess, word) {
  const g = normalize(guess);
  const w = normalize(word);
  if (!g) return false;
  if (g === w) return true;
  if (w.length >= 5 && levenshtein(g, w) === 1) return true;
  return false;
}

export function isClose(guess, word) {
  const g = normalize(guess);
  const w = normalize(word);
  if (!g || g === w) return false;
  return w.length >= 4 && levenshtein(g, w) <= 2;
}

export function mask(word) {
  return word
    .split("")
    .map((ch) => (ch === " " ? "  " : "_"))
    .join(" ");
}
