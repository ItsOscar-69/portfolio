export const POSTER_SIZES = {
  landscape: { width: 1600, height: 1000, suffix: '' },
  portrait: { width: 900, height: 1600, suffix: '-portrait' },
};

// One job per poster file: a landscape and a portrait for every id.
export function posterJobs(ids) {
  return ids.flatMap((id) => Object.values(POSTER_SIZES).map(({ width, height, suffix }) => ({
    id, width, height, file: `public/posters/${id}${suffix}.webp`,
  })));
}

// tier=high: posters render at full quality even under SwiftShader.
export function stillPath(id) {
  return `?still=${id}&tier=high`;
}
