export const coverRatioFields = { '4:3': 'coverLandscape', '3:4': 'coverPortrait', '16:9': 'coverLandscape169', '2.35:1': 'coverLandscape235' }

export function getRatioCover(config, ratio) {
  const cover = config?.[coverRatioFields[ratio]]
  // Old drafts may contain the same explicitly cropped image in both orientation fields.
  if (cover?.ratio && cover.ratio !== ratio) return null
  return cover || null
}

export function saveRatioCover(config, ratio, cover) {
  const field = coverRatioFields[ratio]
  if (field) config[field] = { ...cover, ratio }
}
