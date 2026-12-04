import { useEffect, useState } from 'react'

export function useBlobUrl(blob?: Blob) {
  const [image, setImage] = useState<{ blob: Blob; url: string }>()
  useEffect(() => {
    if (!blob) {
      setImage(undefined)
      return
    }
    const url = URL.createObjectURL(blob)
    setImage({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return image?.blob === blob ? image?.url : undefined
}
