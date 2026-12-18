export type XhsComparablePost = { id: string; title: string; caption: string; updatedAt?: string };

function normalize(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[\p{P}\p{S}\s]/gu, "");
}

function ngrams(value: string) {
  const chars = Array.from(normalize(value));
  const result = new Set<string>();
  for (const size of [2, 3, 4]) {
    for (let i = 0; i + size <= chars.length; i++) result.add(chars.slice(i, i + size).join(""));
  }
  return result;
}

function jaccard(left: string, right: string) {
  const a = ngrams(left);
  const b = ngrams(right);
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const gram of a) if (b.has(gram)) intersection++;
  return intersection / (a.size + b.size - intersection);
}

/** A local editorial warning, not a platform originality or plagiarism score. */
export function findSimilarXhsPosts(candidate: { title: string; caption: string }, previous: XhsComparablePost[], excludeId?: string) {
  const currentCaption = normalize(candidate.caption);
  if (currentCaption.length < 40) return [];
  return previous
    .filter(post => post.id !== excludeId && normalize(post.caption).length >= 40)
    .map(post => ({
      id: post.id,
      title: post.title,
      updatedAt: post.updatedAt,
      score: Math.round((jaccard(candidate.caption, post.caption) * 0.8 + jaccard(candidate.title, post.title) * 0.2) * 100),
    }))
    .filter(result => result.score >= 45)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
