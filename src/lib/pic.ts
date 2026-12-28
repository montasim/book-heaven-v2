/** The address of a cover, smaller: the host makes it (see VITE_RESIZE in netlify.toml). Elsewhere, and while a new one is only chosen, the picture stays as it is. */
export const sized = (img: string, width: 320 | 640, on = import.meta.env.VITE_RESIZE === 'yes') => (on && img.startsWith('/api/covers/') ? `/.netlify/images?url=${encodeURIComponent(img)}&w=${width}` : img)
