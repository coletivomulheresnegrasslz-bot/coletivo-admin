import { supabase } from './supabase'

const BUCKET = 'site-media'
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
const MAX_LOGO_WIDTH = 1000
const MAX_LOGO_HEIGHT = 600
const WEBP_QUALITY = 0.94
const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]

function validateLogoFile(file) {
    if (
        !file ||
        typeof file.type !== 'string' ||
        !file.type.startsWith('image/')
    ) {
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
                reject(
                    new Error('Não foi possível ler as dimensões do logotipo.')
                )
                return
            }

            resolve(image)
        }

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl)
            reject(new Error('Não foi possível carregar o logotipo.'))
        }

        image.src = objectUrl
    })
}

function convertLogoToWebP(
    image,
    maxWidth = MAX_LOGO_WIDTH,
    maxHeight = MAX_LOGO_HEIGHT,
    quality = WEBP_QUALITY
) {
    const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height)
    const canvas = document.createElement('canvas')

    canvas.width = Math.min(
        maxWidth,
        Math.max(1, Math.round(image.width * scale))
    )
    canvas.height = Math.min(
        maxHeight,
        Math.max(1, Math.round(image.height * scale))
    )

    const context = canvas.getContext('2d', { alpha: true })

    if (!context) {
        throw new Error('Não foi possível processar o logotipo.')
    }

    context.clearRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob) {
                    reject(
                        new Error('Falha ao converter o logotipo para WebP.')
                    )
                    return
                }

                resolve(blob)
            },
            'image/webp',
            quality
        )
    })
}

function validateConvertedBlob(blob) {
    if (!blob || !(blob instanceof Blob) || !blob.size) {
        throw new Error(
            'O arquivo WebP gerado para o logotipo é inválido ou está vazio.'
        )
    }

    if (blob.type !== 'image/webp') {
        throw new Error(
            'Não foi possível gerar o logotipo no formato WebP neste navegador.'
        )
    }

    if (blob.size > MAX_FILE_SIZE_BYTES) {
        throw new Error(
            'O logotipo convertido excedeu o limite máximo de 10 MB.'
        )
    }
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

export async function removePartnerImages(paths) {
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
            console.error(
                'Erro ao remover imagens de parceiros no Storage:',
                error
            )
            return {
                ok: false,
                removedPaths: [],
                pendingPaths: validPaths,
                error,
            }
        }

        const removedPaths = Array.isArray(data)
            ? data
                  .map((item) => normalizeStoragePath(item?.name))
                  .filter(Boolean)
            : []

        const pendingPaths = validPaths.filter(
            (path) => !removedPaths.includes(path)
        )

        if (pendingPaths.length) {
            const partialError = new Error(
                'Não foi possível confirmar a remoção de todos os arquivos no Storage.'
            )
            console.error(
                'Remoção incompleta de imagens de parceiros no Storage:',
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
            'Erro inesperado ao remover imagens de parceiros no Storage:',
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

export async function uploadPartnerLogo(file) {
    validateLogoFile(file)

    const image = await loadImage(file)
    const webpBlob = await convertLogoToWebP(
        image,
        MAX_LOGO_WIDTH,
        MAX_LOGO_HEIGHT,
        WEBP_QUALITY
    )

    validateConvertedBlob(webpBlob)

    const id = crypto.randomUUID()
    const imagePath = `partners/${id}.webp`

    await uploadImage(webpBlob, imagePath)

    return {
        image_path: imagePath,
    }
}

export function getPartnerPublicUrl(path) {
    const normalizedPath = normalizeStoragePath(path)

    if (!normalizedPath) return null

    const { data } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(normalizedPath)

    return data?.publicUrl || null
}
