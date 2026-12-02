import { supabase } from './supabase'

const BUCKET = 'site-media'
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
const MAIN_IMAGE_MAX_WIDTH = 1200
const THUMB_IMAGE_MAX_WIDTH = 600
const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]

function validateImageFile(file) {
    if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
        throw new Error('Selecione um arquivo de imagem válido.')
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
        throw new Error('Formato não permitido. Use JPG, JPEG, PNG ou WebP.')
    }

    if (!file.size) {
        throw new Error('O arquivo de imagem selecionado está vazio.')
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
        throw new Error('A imagem deve ter no máximo 10 MB.')
    }
}

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const image = new Image()
        const objectUrl = URL.createObjectURL(file)

        image.onload = () => {
            URL.revokeObjectURL(objectUrl)

            if (!image.width || !image.height) {
                reject(new Error('Não foi possível ler as dimensões da imagem.'))
                return
            }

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

    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))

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

function normalizeStoragePath(path) {
    return typeof path === 'string' ? path.trim().replace(/^\/+/, '') : ''
}

export async function removeTeamImages(paths) {
    const rawList = Array.isArray(paths) ? paths : [paths]
    const validPaths = [
        ...new Set(rawList.map(normalizeStoragePath).filter(Boolean)),
    ]

    if (!validPaths.length) {
        return {
            ok: true,
            removedPaths: [],
            pendingPaths: [],
            error: null,
        }
    }

    try {
        const { data, error } = await supabase.storage
            .from(BUCKET)
            .remove(validPaths)

        if (error) {
            console.error('Erro ao remover imagens da equipe no Storage:', error)
            return {
                ok: false,
                removedPaths: [],
                pendingPaths: validPaths,
                error,
            }
        }

        const removedPaths = Array.isArray(data)
            ? data.map((item) => normalizeStoragePath(item?.name)).filter(Boolean)
            : []

        const pendingPaths = validPaths.filter(
            (path) => !removedPaths.includes(path)
        )

        if (pendingPaths.length) {
            const partialError = new Error(
                'Não foi possível confirmar a remoção de todos os arquivos no Storage.'
            )
            console.error(
                'Remoção incompleta de imagens da equipe no Storage:',
                pendingPaths
            )
            return {
                ok: false,
                removedPaths,
                pendingPaths,
                error: partialError,
            }
        }

        return {
            ok: true,
            removedPaths,
            pendingPaths: [],
            error: null,
        }
    } catch (error) {
        console.error(
            'Erro inesperado ao remover imagens da equipe no Storage:',
            error
        )
        return {
            ok: false,
            removedPaths: [],
            pendingPaths: validPaths,
            error,
        }
    }
}

export async function uploadTeamImages(file) {
    validateImageFile(file)

    const image = await loadImage(file)

    const mainImage = await convertToWebP(image, MAIN_IMAGE_MAX_WIDTH, 0.82)
    const thumbImage = await convertToWebP(image, THUMB_IMAGE_MAX_WIDTH, 0.78)

    const id = crypto.randomUUID()
    const imagePath = `team/${id}.webp`
    const thumbPath = `team/thumbs/${id}.webp`

    await uploadImage(mainImage, imagePath)

    try {
        await uploadImage(thumbImage, thumbPath)
    } catch (error) {
        const rollback = await removeTeamImages([imagePath])

        if (!rollback.ok) {
            const wrappedError =
                error instanceof Error
                    ? error
                    : new Error('Falha ao enviar a miniatura da fotografia.')
            wrappedError.storageCleanup = rollback
            wrappedError.pendingPaths = rollback.pendingPaths
            wrappedError.cleanupWarning =
                'Falha ao enviar a miniatura e não foi possível remover automaticamente a imagem principal já enviada no Storage.'
            throw wrappedError
        }

        throw error
    }

    return {
        image_path: imagePath,
        thumb_path: thumbPath,
    }
}

export function getTeamPublicUrl(path) {
    if (!path || typeof path !== 'string' || !path.trim()) return null

    const { data } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(path.trim())

    return data?.publicUrl || null
}

export function getTeamImageUrls(member = {}) {
    return {
        imageUrl: getTeamPublicUrl(member?.image_path),
        thumbUrl: getTeamPublicUrl(member?.thumb_path),
    }
}
