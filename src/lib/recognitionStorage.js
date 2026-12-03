import { supabase } from './supabase'

export const RECOGNITION_STORAGE_BUCKET = 'site-media'
export const RECOGNITION_STORAGE_PREFIX = 'recognitions'
export const DEFAULT_MAX_INPUT_FILE_SIZE_BYTES = 10 * 1024 * 1024
export const DEFAULT_MAX_UPLOAD_FILE_SIZE_BYTES = 5 * 1024 * 1024
export const DEFAULT_CERTIFICATE_MAX_WIDTH = 1800
export const DEFAULT_CERTIFICATE_MAX_HEIGHT = 1800
export const DEFAULT_CERTIFICATE_WEBP_QUALITY = 0.9

const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]

function formatSizeMb(bytes) {
    const mb = bytes / (1024 * 1024)
    return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`
}

function resolveUploadOptions(options = {}) {
    const maxInputFileSizeBytes =
        typeof options.maxInputFileSizeBytes === 'number' &&
        Number.isFinite(options.maxInputFileSizeBytes) &&
        options.maxInputFileSizeBytes > 0
            ? options.maxInputFileSizeBytes
            : DEFAULT_MAX_INPUT_FILE_SIZE_BYTES

    const maxUploadFileSizeBytes =
        typeof options.maxUploadFileSizeBytes === 'number' &&
        Number.isFinite(options.maxUploadFileSizeBytes) &&
        options.maxUploadFileSizeBytes > 0
            ? options.maxUploadFileSizeBytes
            : DEFAULT_MAX_UPLOAD_FILE_SIZE_BYTES

    const maxWidth =
        typeof options.maxWidth === 'number' &&
        Number.isInteger(options.maxWidth) &&
        options.maxWidth > 0
            ? options.maxWidth
            : DEFAULT_CERTIFICATE_MAX_WIDTH

    const maxHeight =
        typeof options.maxHeight === 'number' &&
        Number.isInteger(options.maxHeight) &&
        options.maxHeight > 0
            ? options.maxHeight
            : DEFAULT_CERTIFICATE_MAX_HEIGHT

    const quality =
        typeof options.quality === 'number' &&
        Number.isFinite(options.quality) &&
        options.quality > 0 &&
        options.quality <= 1
            ? options.quality
            : DEFAULT_CERTIFICATE_WEBP_QUALITY

    return {
        maxInputFileSizeBytes,
        maxUploadFileSizeBytes,
        maxWidth,
        maxHeight,
        quality,
    }
}

function validateCertificateFile(file, maxInputFileSizeBytes) {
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

    if (file.size > maxInputFileSizeBytes) {
        throw new Error(
            `A imagem do certificado deve ter no máximo ${formatSizeMb(maxInputFileSizeBytes)}.`
        )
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
                    new Error(
                        'Não foi possível ler as dimensões da imagem do certificado.'
                    )
                )
                return
            }

            resolve(image)
        }

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl)
            reject(
                new Error('Não foi possível carregar a imagem do certificado.')
            )
        }

        image.src = objectUrl
    })
}

function convertCertificateToWebP(image, maxWidth, maxHeight, quality) {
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
        throw new Error('Não foi possível processar a imagem do certificado.')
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
                        new Error(
                            'Falha ao converter a imagem do certificado para WebP.'
                        )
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

function validateConvertedBlob(blob, maxUploadFileSizeBytes) {
    if (!blob || !(blob instanceof Blob) || !blob.size) {
        throw new Error(
            'O arquivo WebP gerado para o certificado é inválido ou está vazio.'
        )
    }

    if (blob.type !== 'image/webp') {
        throw new Error(
            'Não foi possível gerar o certificado no formato WebP neste navegador.'
        )
    }

    if (blob.size > maxUploadFileSizeBytes) {
        throw new Error(
            `A imagem convertida do certificado excedeu o limite máximo de ${formatSizeMb(maxUploadFileSizeBytes)} para envio.`
        )
    }
}

async function uploadImage(blob, path) {
    const { error } = await supabase.storage
        .from(RECOGNITION_STORAGE_BUCKET)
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

export async function removeRecognitionImages(paths) {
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
            .from(RECOGNITION_STORAGE_BUCKET)
            .remove(validPaths)

        if (error) {
            console.error(
                'Erro ao remover imagens de certificados no Storage:',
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
                'Remoção incompleta de imagens de certificados no Storage:',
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
            'Erro inesperado ao remover imagens de certificados no Storage:',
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

export async function uploadRecognitionCertificate(file, options = {}) {
    const {
        maxInputFileSizeBytes,
        maxUploadFileSizeBytes,
        maxWidth,
        maxHeight,
        quality,
    } = resolveUploadOptions(options)

    validateCertificateFile(file, maxInputFileSizeBytes)

    const image = await loadImage(file)
    const webpBlob = await convertCertificateToWebP(
        image,
        maxWidth,
        maxHeight,
        quality
    )

    validateConvertedBlob(webpBlob, maxUploadFileSizeBytes)

    const id = crypto.randomUUID()
    const imagePath = `${RECOGNITION_STORAGE_PREFIX}/${id}.webp`

    await uploadImage(webpBlob, imagePath)

    return {
        certificate_image_path: imagePath,
    }
}

export function getRecognitionImageUrl(path) {
    const normalizedPath = normalizeStoragePath(path)

    if (!normalizedPath) return null

    const { data } = supabase.storage
        .from(RECOGNITION_STORAGE_BUCKET)
        .getPublicUrl(normalizedPath)

    return data?.publicUrl || null
}
