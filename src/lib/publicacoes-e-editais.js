export const PUBLICACOES_E_EDITAIS_ID = 'publicacoes-e-editais'
export const PUBLICACOES_E_EDITAIS_LABEL = 'Publicações e editais'
export const PUBLICACOES_E_EDITAIS_NUMBER = '05'
export const PUBLICACOES_E_EDITAIS_DESCRIPTION =
    'Publicações institucionais, chamamentos públicos, editais e comunicados oficiais.'

export const PUBLICACOES_E_EDITAIS_CONFIG = Object.freeze({
    value: PUBLICACOES_E_EDITAIS_ID,
    id: PUBLICACOES_E_EDITAIS_ID,
    number: PUBLICACOES_E_EDITAIS_NUMBER,
    label: PUBLICACOES_E_EDITAIS_LABEL,
    description: PUBLICACOES_E_EDITAIS_DESCRIPTION,
    table: 'transparency_documents',
    storageBucket: 'transparency-docs',
})

export default PUBLICACOES_E_EDITAIS_CONFIG
