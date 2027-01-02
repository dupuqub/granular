// Decodes the embedded pictures of a shape for all the renderers that share it.
async function decodeImages(shape, decoded = () => {}) {
  const images = shape.images
  if (!images?.length) return

  // Publish the pictures together so a failed decode leaves the shape ready to retry.
  const ready = []
  for (const image of images) {
    if (!image.picture) {
      let picture
      try {
        const blob = new Blob([image.bytes], { type: image.type })
        picture = await createImageBitmap(blob, {
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none'
        })
      } catch {
        throw new Error(`${image.label} can't be read.`)
      }
      ready.push({ image, picture })
    }
    decoded()
  }
  for (const { image, picture } of ready) image.picture = picture
}
