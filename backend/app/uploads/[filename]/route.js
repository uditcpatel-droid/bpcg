import path from 'node:path'
import { readFile } from 'node:fs/promises'

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
}

export async function GET(_request, context) {
  const { filename } = await context.params
  const safeName = path.basename(String(filename ?? ''))
  if (!safeName || safeName !== filename) {
    return new Response('Not found', { status: 404 })
  }

  const ext = path.extname(safeName).toLowerCase()
  const contentType = MIME_BY_EXT[ext]
  if (!contentType) {
    return new Response('Not found', { status: 404 })
  }

  const filePath = path.join(process.cwd(), 'public', 'uploads', safeName)
  try {
    const data = await readFile(filePath)
    return new Response(data, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}
