
import { supabase } from './supabase'

const BUCKET = 'site-media'

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const image = new Image()
        const objectUrl = URL.createObjectURL(file)

        image.onload = () => {
            URL.revokeObjectURL(objectUrl)
            resolve(image)
        }

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl)
            reject(new Error('Não foi possível carregar a imagem.'))
        }

        image.src = objectUrl
    })
}

function convertToWebP(image, maxWidth, quality = 0.82) {
    const scale = Math.min(1, maxWidth / image.width)
    const canvas = document.createElement('canvas')

    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)

    const context = canvas.getContext('2d')

    if (!context) {
        throw new Error('Não foi possível processar a imagem.')
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) resolve(blob)
                else reject(new Error('Falha ao converter imagem para WebP.'))
            },
            'image/webp',
            quality
        )
    })
}

async function uploadImage(blob, path) {
    const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, blob, {
            contentType: 'image/webp',
            upsert: false,
        })

    if (error) throw error

    return path
}

export async function uploadNewsImages(file) {
    if (!file || !file.type.startsWith('image/')) {
        throw new Error('Selecione um arquivo de imagem válido.')
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']

    if (!allowedTypes.includes(file.type)) {
        throw new Error('Formato não permitido. Use JPG, PNG ou WebP.')
    }

    if (file.size > 10 * 1024 * 1024) {
        throw new Error('A imagem deve ter no máximo 10 MB.')
    }

    const image = await loadImage(file)

    const mainImage = await convertToWebP(image, 1600)
    const thumbImage = await convertToWebP(image, 600, 0.78)

    const id = crypto.randomUUID()
    const imagePath = `news/${id}.webp`
    const thumbPath = `news/thumbs/${id}.webp`

    await uploadImage(mainImage, imagePath)

    try {
        await uploadImage(thumbImage, thumbPath)
    } catch (error) {
        await supabase.storage.from(BUCKET).remove([imagePath])
        throw error
    }

    return {
        image_path: imagePath,
        thumb_path: thumbPath,
    }
}
