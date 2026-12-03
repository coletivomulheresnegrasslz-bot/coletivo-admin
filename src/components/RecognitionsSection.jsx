import { useEffect, useMemo, useState } from 'react'
import {
    MAX_RECOGNITION_YEAR,
    MIN_RECOGNITION_YEAR,
    createRecognition,
    deleteRecognition,
    getRecognitions,
    removeRecognitionCertificate,
    updateRecognition,
    updateRecognitionActive,
    updateRecognitionsOrder,
} from '../lib/recognitionsService'
import {
    DEFAULT_MAX_INPUT_FILE_SIZE_BYTES,
    DEFAULT_MAX_UPLOAD_FILE_SIZE_BYTES,
    RECOGNITION_STORAGE_BUCKET,
    getRecognitionImageUrl,
} from '../lib/recognitionStorage'

const ALLOWED_IMAGE_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]

function formatMb(bytes) {
    const mb = bytes / (1024 * 1024)
    return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`
}

function createEmptyForm(defaultOrder = '1') {
    return {
        title: '',
        organization: '',
        year: String(new Date().getFullYear()),
        recognition_type: '',
        certificate_date: '',
        detail: '',
        display_order: String(defaultOrder),
        is_active: true,
    }
}

function RefreshIcon() {
    return (
        <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
        </svg>
    )
}

function CertificateIcon() {
    return (
        <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526" />
            <circle cx="12" cy="8" r="6" />
        </svg>
    )
}

function WarningIcon() {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
        </svg>
    )
}

export default function RecognitionsSection({
    helpers,
    confirmBusy,
    onRequestConfirm,
    onSummaryChange,
}) {
    const {
        sortItems,
        buildOrderMoveUpdates,
        getNextDisplayOrder,
        renderFeedbackBanners,
        renderFilterBar,
        renderOrderControls,
    } = helpers

    const [recognitions, setRecognitions] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [saving, setSaving] = useState(false)
    const [busyId, setBusyId] = useState(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshWarning, setRefreshWarning] = useState('')
    const [storageWarning, setStorageWarning] = useState(null)

    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(() => createEmptyForm('1'))
    const [certificateFile, setCertificateFile] = useState(null)
    const [fileInputKey, setFileInputKey] = useState(0)
    const [missingCertificates, setMissingCertificates] = useState({})
    const [orderDrafts, setOrderDrafts] = useState({})

    useEffect(() => {
        let active = true

        async function initialize() {
            try {
                const data = await getRecognitions({ includeInactive: true })
                if (!active) return
                const list = sortItems(data || [])
                setRecognitions(list)
                setForm(createEmptyForm(getNextDisplayOrder(list)))
            } catch (err) {
                console.error(err)
                if (active) {
                    setError(
                        'Não foi possível carregar os prêmios e reconhecimentos.'
                    )
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        initialize()

        return () => {
            active = false
        }
    }, [sortItems, getNextDisplayOrder])

    const localPreviewUrl = useMemo(
        () => (certificateFile ? URL.createObjectURL(certificateFile) : null),
        [certificateFile]
    )

    useEffect(() => {
        if (!localPreviewUrl) return undefined

        return () => {
            URL.revokeObjectURL(localPreviewUrl)
        }
    }, [localPreviewUrl])

    const sortedRecognitions = useMemo(
        () => sortItems(recognitions),
        [recognitions, sortItems]
    )

    useEffect(() => {
        if (loading) return
        const activeCount = recognitions.filter((item) => item.is_active).length
        const certCount = recognitions.filter(
            (item) => Boolean(item.certificate_image_path)
        ).length
        onSummaryChange('reconhecimentos', {
            total: recognitions.length,
            active: activeCount,
            extra: certCount > 0 ? `${certCount} com certificado` : '',
            loaded: true,
        })
    }, [recognitions, loading, onSummaryChange])

    const filteredRecognitions = useMemo(() => {
        const searchText = search.toLowerCase().trim()

        return sortedRecognitions.filter((item) => {
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && item.is_active) ||
                (statusFilter === 'inactive' && !item.is_active)

            const matchesSearch =
                !searchText ||
                (item.title || '').toLowerCase().includes(searchText) ||
                (item.organization || '').toLowerCase().includes(searchText) ||
                String(item.year || '').includes(searchText) ||
                (item.recognition_type || '')
                    .toLowerCase()
                    .includes(searchText) ||
                (item.certificate_date || '')
                    .toLowerCase()
                    .includes(searchText) ||
                (item.detail || '').toLowerCase().includes(searchText)

            return matchesStatus && matchesSearch
        })
    }, [sortedRecognitions, search, statusFilter])

    const editingItem = useMemo(
        () => recognitions.find((item) => item.id === editingId) || null,
        [recognitions, editingId]
    )

    const existingEditingCertUrl = useMemo(() => {
        if (!editingItem?.certificate_image_path) return null
        return getRecognitionImageUrl(editingItem.certificate_image_path)
    }, [editingItem])

    const isEditingCertMissing = Boolean(
        editingItem &&
            !localPreviewUrl &&
            editingItem.certificate_image_path &&
            missingCertificates[editingItem.id]
    )

    const activePreviewUrl = localPreviewUrl || existingEditingCertUrl

    function clearFeedback() {
        setError('')
        setSuccess('')
        setRefreshWarning('')
        setStorageWarning(null)
    }

    function captureCleanupWarning(title, message, storageCleanup) {
        if (!message && (!storageCleanup || storageCleanup.ok)) return false

        setStorageWarning({
            title,
            message:
                message ||
                'A operação no cadastro foi concluída, mas o arquivo anterior pode permanecer armazenado no Storage.',
            pendingPaths: storageCleanup?.pendingPaths || [],
        })
        return true
    }

    function captureErrorWithCleanup(err, fallbackMessage) {
        setError(err?.message || fallbackMessage)

        if (err?.cleanupWarning || err?.pendingPaths?.length) {
            setStorageWarning({
                title: 'Pendência de limpeza no Storage',
                message:
                    err.cleanupWarning ||
                    'Não foi possível remover automaticamente o certificado temporário no Storage.',
                pendingPaths: err.pendingPaths || [],
            })
        }
    }

    async function refreshRecognitions() {
        try {
            const data = await getRecognitions({ includeInactive: true })
            const list = sortItems(data || [])
            setRecognitions(list)
            setMissingCertificates({})
            setOrderDrafts({})
            setRefreshWarning('')
            return { ok: true, list }
        } catch (err) {
            console.error(err)
            return { ok: false, list: null }
        }
    }

    async function handleManualRefresh() {
        if (refreshing || loading) return

        setRefreshing(true)
        setError('')

        try {
            const result = await refreshRecognitions()
            if (!result.ok) {
                setError(
                    'Não foi possível atualizar a listagem de reconhecimentos. Tente novamente.'
                )
            }
        } finally {
            setRefreshing(false)
        }
    }

    function resetForm(nextList = recognitions) {
        setEditingId(null)
        setForm(createEmptyForm(getNextDisplayOrder(nextList)))
        setCertificateFile(null)
        setFileInputKey((current) => current + 1)
    }

    function startEditing(item) {
        setEditingId(item.id)
        setForm({
            title: item.title || '',
            organization: item.organization || '',
            year:
                item.year !== undefined && item.year !== null
                    ? String(item.year)
                    : String(new Date().getFullYear()),
            recognition_type: item.recognition_type || '',
            certificate_date: item.certificate_date || '',
            detail: item.detail || '',
            display_order: String(
                Number.isInteger(item.display_order) ? item.display_order : 0
            ),
            is_active: Boolean(item.is_active),
        })
        setCertificateFile(null)
        setFileInputKey((current) => current + 1)
        clearFeedback()

        document
            .getElementById('impact-recognitions-editor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    function handleFieldChange(event) {
        const { name, value } = event.target

        if (name === 'is_active') {
            setForm((current) => ({
                ...current,
                is_active: value === 'active',
            }))
            return
        }

        setForm((current) => ({
            ...current,
            [name]: value,
        }))
    }

    function handleCertificateFileChange(event) {
        const selected = event.target.files?.[0] || null

        if (!selected) {
            setCertificateFile(null)
            return
        }

        if (
            !selected.type ||
            !ALLOWED_IMAGE_TYPES.includes(selected.type.toLowerCase())
        ) {
            setError('Formato não permitido. Use JPG, JPEG, PNG ou WebP.')
            setCertificateFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        if (!selected.size) {
            setError('O arquivo de imagem selecionado está vazio.')
            setCertificateFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        if (selected.size > DEFAULT_MAX_INPUT_FILE_SIZE_BYTES) {
            setError(
                `A imagem do certificado deve ter no máximo ${formatMb(DEFAULT_MAX_INPUT_FILE_SIZE_BYTES)}.`
            )
            setCertificateFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        setError('')
        setCertificateFile(selected)
    }

    function clearSelectedCertificateFile() {
        setCertificateFile(null)
        setFileInputKey((current) => current + 1)
    }

    function markCertificateMissing(id) {
        setMissingCertificates((prev) =>
            prev[id] ? prev : { ...prev, [id]: true }
        )
    }

    function markCertificateAvailable(id) {
        setMissingCertificates((prev) => {
            if (!prev[id]) return prev
            const next = { ...prev }
            delete next[id]
            return next
        })
    }

    async function handleSubmit(event) {
        event.preventDefault()
        clearFeedback()

        const trimmedTitle = form.title.trim()
        const trimmedOrganization = form.organization.trim()
        const trimmedDetail = form.detail.trim()
        const trimmedType = form.recognition_type.trim()
        const trimmedDate = form.certificate_date.trim()

        if (trimmedTitle.length < 2) {
            setError(
                'Informe o título do reconhecimento com pelo menos 2 caracteres.'
            )
            return
        }

        if (trimmedOrganization.length < 2) {
            setError(
                'Informe a instituição responsável com pelo menos 2 caracteres.'
            )
            return
        }

        if (trimmedDetail.length < 5) {
            setError(
                'Informe os detalhes do reconhecimento com pelo menos 5 caracteres.'
            )
            return
        }

        const parsedYear = Number(form.year)
        if (
            form.year === '' ||
            !Number.isInteger(parsedYear) ||
            parsedYear < MIN_RECOGNITION_YEAR ||
            parsedYear > MAX_RECOGNITION_YEAR
        ) {
            setError(
                `O ano deve ser um número inteiro entre ${MIN_RECOGNITION_YEAR} e ${MAX_RECOGNITION_YEAR}.`
            )
            return
        }

        const parsedOrder = Number(form.display_order)
        if (
            form.display_order === '' ||
            !Number.isInteger(parsedOrder) ||
            parsedOrder < 0
        ) {
            setError(
                'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
            )
            return
        }

        setSaving(true)

        try {
            const payload = {
                title: trimmedTitle,
                organization: trimmedOrganization,
                year: parsedYear,
                recognition_type: trimmedType || null,
                certificate_date: trimmedDate || null,
                detail: trimmedDetail,
                display_order: parsedOrder,
                is_active: Boolean(form.is_active),
            }

            if (editingId) {
                const result = await updateRecognition(
                    editingId,
                    payload,
                    certificateFile
                )

                if (result?.data) {
                    setRecognitions((current) =>
                        sortItems(
                            current.map((item) =>
                                item.id === result.data.id ? result.data : item
                            )
                        )
                    )
                    markCertificateAvailable(result.data.id)
                }

                const refreshResult = await refreshRecognitions()
                resetForm(refreshResult.ok ? refreshResult.list : recognitions)

                const hasWarning = captureCleanupWarning(
                    'Reconhecimento atualizado — atenção à limpeza do Storage',
                    result?.warning ||
                        (result?.storageCleanup && !result.storageCleanup.ok
                            ? 'O reconhecimento foi atualizado, mas o certificado anterior pode permanecer armazenado no Storage.'
                            : null),
                    result?.storageCleanup
                )

                if (!refreshResult.ok) {
                    setRefreshWarning(
                        'As alterações foram salvas no banco, mas não foi possível sincronizar a listagem completa.'
                    )
                } else if (!hasWarning) {
                    setSuccess('Reconhecimento atualizado com sucesso!')
                }
            } else {
                const created = await createRecognition(
                    payload,
                    certificateFile
                )
                const refreshResult = await refreshRecognitions()

                if (!refreshResult.ok && created?.id) {
                    setRecognitions((current) =>
                        sortItems([
                            ...current.filter((item) => item.id !== created.id),
                            created,
                        ])
                    )
                }

                resetForm(refreshResult.ok ? refreshResult.list : recognitions)

                if (!refreshResult.ok) {
                    setRefreshWarning(
                        'O reconhecimento foi cadastrado no banco, mas não foi possível sincronizar a listagem completa.'
                    )
                } else {
                    setSuccess('Reconhecimento cadastrado com sucesso!')
                }
            }
        } catch (err) {
            console.error(err)
            captureErrorWithCleanup(
                err,
                'Não foi possível salvar os dados do reconhecimento.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function handleToggleActive(item) {
        if (busyId || saving || confirmBusy) return

        const nextActive = !item.is_active
        clearFeedback()
        setBusyId(item.id)

        try {
            const updated = await updateRecognitionActive(item.id, nextActive)

            if (updated?.id) {
                setRecognitions((current) =>
                    sortItems(
                        current.map((entry) =>
                            entry.id === updated.id ? updated : entry
                        )
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({ ...current, is_active: nextActive }))
            }

            const refreshResult = await refreshRecognitions()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    nextActive
                        ? `"${item.title}" foi ativado no banco, mas não foi possível recarregar a listagem completa.`
                        : `"${item.title}" foi desativado no banco, mas não foi possível recarregar a listagem completa.`
                )
            } else {
                setSuccess(
                    nextActive
                        ? `Reconhecimento "${item.title}" ativado com sucesso!`
                        : `Reconhecimento "${item.title}" desativado com sucesso.`
                )
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível alterar a situação do reconhecimento.'
            )
        } finally {
            setBusyId(null)
        }
    }

    async function handleSaveInlineOrder(item) {
        if (busyId || saving || confirmBusy) return

        const rawDraft =
            orderDrafts[item.id] !== undefined
                ? orderDrafts[item.id]
                : String(item.display_order ?? 0)
        const parsed = Number(rawDraft)

        if (rawDraft === '' || !Number.isInteger(parsed) || parsed < 0) {
            setError(
                'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
            )
            return
        }

        if (parsed === item.display_order) return

        clearFeedback()
        setBusyId(item.id)

        try {
            const updated = await updateRecognitionsOrder(item.id, parsed)

            if (updated?.id) {
                setRecognitions((current) =>
                    sortItems(
                        current.map((entry) =>
                            entry.id === updated.id ? updated : entry
                        )
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({
                    ...current,
                    display_order: String(parsed),
                }))
            }

            const refreshResult = await refreshRecognitions()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    `A nova ordem (${parsed}) foi salva no banco, mas não foi possível recarregar a listagem.`
                )
            } else {
                setSuccess(
                    `Ordem de "${item.title}" atualizada para ${parsed}.`
                )
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível atualizar a ordem do reconhecimento.'
            )
        } finally {
            setBusyId(null)
        }
    }

    async function handleMoveRecognition(item, direction) {
        if (busyId || saving || confirmBusy) return

        const currentIndex = sortedRecognitions.findIndex(
            (entry) => entry.id === item.id
        )
        const targetIndex = currentIndex + direction

        if (
            currentIndex < 0 ||
            targetIndex < 0 ||
            targetIndex >= sortedRecognitions.length
        ) {
            return
        }

        const updates = buildOrderMoveUpdates(
            sortedRecognitions,
            currentIndex,
            targetIndex
        )

        if (!updates.length) return

        clearFeedback()
        setBusyId(item.id)

        try {
            const updatedRecords = await updateRecognitionsOrder(updates)

            if (Array.isArray(updatedRecords) && updatedRecords.length) {
                const updatedById = new Map(
                    updatedRecords.map((record) => [record.id, record])
                )
                setRecognitions((current) =>
                    sortItems(
                        current.map((entry) =>
                            updatedById.has(entry.id)
                                ? updatedById.get(entry.id)
                                : entry
                        )
                    )
                )

                if (editingId && updatedById.has(editingId)) {
                    setForm((current) => ({
                        ...current,
                        display_order: String(
                            updatedById.get(editingId).display_order ?? 0
                        ),
                    }))
                }
            }

            const refreshResult = await refreshRecognitions()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    'A nova ordenação foi salva no banco, mas não foi possível sincronizar a listagem completa.'
                )
            } else {
                setSuccess('Ordem dos reconhecimentos atualizada com sucesso!')
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível reordenar os reconhecimentos.'
            )
            const refreshResult = await refreshRecognitions()
            if (!refreshResult.ok) {
                setRefreshWarning(
                    'Além do erro ao reordenar, não foi possível recarregar a listagem atual.'
                )
            }
        } finally {
            setBusyId(null)
        }
    }

    function requestRemoveCertificate(item) {
        if (busyId || saving || confirmBusy || !item.certificate_image_path) {
            return
        }

        onRequestConfirm({
            variant: 'warning',
            eyebrow: 'Remover certificado',
            title: 'Deseja remover a imagem do certificado?',
            description:
                'Apenas o certificado será desvinculado e removido do Storage. O prêmio ou reconhecimento continuará cadastrado normalmente.',
            previewTitle: item.title,
            previewSubtitle: `${item.organization} (${item.year})`,
            previewMeta: item.certificate_image_path,
            confirmLabel: 'Sim, remover certificado',
            busyLabel: 'Removendo...',
            cancelLabel: 'Não',
            iconType: 'image-off',
            onConfirm: async () => {
                clearFeedback()
                try {
                    const result = await removeRecognitionCertificate(item.id)

                    if (result?.data) {
                        setRecognitions((current) =>
                            sortItems(
                                current.map((entry) =>
                                    entry.id === result.data.id
                                        ? result.data
                                        : entry
                                )
                            )
                        )
                        markCertificateAvailable(result.data.id)
                    }

                    if (editingId === item.id) {
                        clearSelectedCertificateFile()
                    }

                    const refreshResult = await refreshRecognitions()

                    const hasWarning = captureCleanupWarning(
                        'Certificado desvinculado — atenção à limpeza do Storage',
                        result?.warning ||
                            (result?.storageCleanup && !result.storageCleanup.ok
                                ? 'O certificado foi desvinculado do reconhecimento, mas o arquivo anterior pode continuar armazenado no Storage.'
                                : null),
                        result?.storageCleanup
                    )

                    if (!refreshResult.ok) {
                        setRefreshWarning(
                            'O certificado foi desvinculado no banco, mas não foi possível recarregar a listagem completa.'
                        )
                    } else if (!hasWarning) {
                        setSuccess(
                            `Certificado de "${item.title}" removido com sucesso. O cadastro foi mantido.`
                        )
                    }
                } catch (err) {
                    console.error(err)
                    setError(
                        err.message ||
                            'Não foi possível remover o certificado do reconhecimento.'
                    )
                }
            },
        })
    }

    function requestDelete(item) {
        if (busyId || saving || confirmBusy) return

        onRequestConfirm({
            variant: 'danger',
            eyebrow: 'Confirmar exclusão',
            title: 'Deseja excluir este reconhecimento?',
            description:
                'Essa ação remove definitivamente o reconhecimento do banco de dados e tenta excluir a imagem do certificado associada no Storage. Não poderá ser desfeita.',
            previewTitle: item.title,
            previewSubtitle: `${item.organization} • ${item.year}`,
            previewMeta: item.certificate_date || undefined,
            confirmLabel: 'Sim, excluir',
            busyLabel: 'Excluindo...',
            cancelLabel: 'Não',
            iconType: 'trash',
            onConfirm: async () => {
                clearFeedback()
                try {
                    const result = await deleteRecognition(item.id)
                    const deletedId = result?.deletedId || item.id
                    const remaining = recognitions.filter(
                        (entry) => entry.id !== deletedId
                    )
                    setRecognitions(remaining)

                    if (editingId === deletedId) {
                        resetForm(remaining)
                    }

                    const refreshResult = await refreshRecognitions()

                    const hasWarning = captureCleanupWarning(
                        'Reconhecimento excluído — atenção à limpeza do Storage',
                        result?.warning ||
                            (result?.storageCleanup && !result.storageCleanup.ok
                                ? `O reconhecimento "${item.title}" foi excluído do banco, mas a imagem do certificado pode permanecer armazenada no Storage.`
                                : null),
                        result?.storageCleanup
                    )

                    if (!refreshResult.ok) {
                        setRefreshWarning(
                            `O reconhecimento "${item.title}" foi excluído do banco, mas não foi possível recarregar a listagem completa.`
                        )
                    } else if (!hasWarning) {
                        setSuccess(
                            `Reconhecimento "${item.title}" excluído com sucesso!`
                        )
                    }
                } catch (err) {
                    console.error(err)
                    setError(
                        err.message ||
                            'Não foi possível excluir o reconhecimento.'
                    )
                }
            },
        })
    }

    return (
        <div>
            {renderFeedbackBanners({
                error,
                storageWarning,
                onDismissStorageWarning: () => setStorageWarning(null),
                refreshWarning,
                onDismissRefreshWarning: () => setRefreshWarning(''),
                onRetryRefresh: handleManualRefresh,
                refreshing,
                success,
            })}

            <section
                className="impact-manager__editor"
                id="impact-recognitions-editor"
            >
                <div className="impact-manager__section-heading">
                    <div>
                        <h2>
                            {editingId
                                ? 'Editar prêmio ou reconhecimento'
                                : 'Novo prêmio ou reconhecimento'}
                        </h2>
                        <p>
                            Cadastre premiações, moções e certificados oficiais.
                            O envio da imagem do certificado é opcional.
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={() => {
                                resetForm(recognitions)
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="impact-manager__editor-layout">
                        <div className="impact-manager__form-grid">
                            <label className="impact-manager__field impact-manager__field--full">
                                <span>Título do reconhecimento *</span>
                                <input
                                    name="title"
                                    value={form.title}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Prêmio PERIFERIA VIVA"
                                    maxLength={160}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
                                <span>Instituição concedente *</span>
                                <input
                                    name="organization"
                                    value={form.organization}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Ministério das Cidades - Secretaria Nacional de Periferias"
                                    maxLength={180}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Ano *</span>
                                <input
                                    type="number"
                                    name="year"
                                    min={MIN_RECOGNITION_YEAR}
                                    max={MAX_RECOGNITION_YEAR}
                                    step="1"
                                    value={form.year}
                                    onChange={handleFieldChange}
                                    required
                                />
                                <small>
                                    Inteiro entre {MIN_RECOGNITION_YEAR} e{' '}
                                    {MAX_RECOGNITION_YEAR}.
                                </small>
                            </label>

                            <label className="impact-manager__field">
                                <span>Tipo de reconhecimento (opcional)</span>
                                <input
                                    name="recognition_type"
                                    value={form.recognition_type}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: RECONHECIMENTO INDIVIDUAL"
                                    maxLength={100}
                                />
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
                                <span>
                                    Local e data do certificado (opcional)
                                </span>
                                <input
                                    name="certificate_date"
                                    value={form.certificate_date}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: São Luís, 25 de outubro de 2023"
                                    maxLength={120}
                                />
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
                                <span>Detalhes e contexto *</span>
                                <textarea
                                    name="detail"
                                    rows={4}
                                    value={form.detail}
                                    onChange={handleFieldChange}
                                    placeholder="Descreva a conquista, portaria ou motivo da outorga..."
                                    maxLength={1200}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Ordem de exibição *</span>
                                <input
                                    type="number"
                                    name="display_order"
                                    min="0"
                                    step="1"
                                    value={form.display_order}
                                    onChange={handleFieldChange}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Situação *</span>
                                <select
                                    name="is_active"
                                    value={
                                        form.is_active ? 'active' : 'inactive'
                                    }
                                    onChange={handleFieldChange}
                                    required
                                >
                                    <option value="active">
                                        Ativo (exibido no site)
                                    </option>
                                    <option value="inactive">
                                        Inativo (oculto no site)
                                    </option>
                                </select>
                            </label>

                            <div className="impact-manager__field impact-manager__field--full">
                                <label
                                    htmlFor="recognition-cert-input"
                                    className="impact-manager__field-label"
                                >
                                    Imagem do certificado{' '}
                                    {editingItem?.certificate_image_path
                                        ? '(opcional — selecionar novo arquivo substitui o certificado atual)'
                                        : '(opcional)'}
                                </label>
                                <input
                                    id="recognition-cert-input"
                                    key={fileInputKey}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleCertificateFileChange}
                                />
                                <small>
                                    JPG, JPEG, PNG ou WebP (entrada até{' '}
                                    {formatMb(
                                        DEFAULT_MAX_INPUT_FILE_SIZE_BYTES
                                    )}
                                    ). Convertido automaticamente para WebP
                                    preservando legibilidade (envio até{' '}
                                    {formatMb(
                                        DEFAULT_MAX_UPLOAD_FILE_SIZE_BYTES
                                    )}
                                    ) em <code>recognitions/</code>.
                                </small>

                                {certificateFile && (
                                    <div className="impact-manager__file-pill">
                                        <span>
                                            Arquivo selecionado:{' '}
                                            <strong>
                                                {certificateFile.name}
                                            </strong>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={
                                                clearSelectedCertificateFile
                                            }
                                            disabled={saving}
                                        >
                                            Descartar arquivo
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <aside
                            className="impact-manager__preview-panel"
                            aria-label="Prévia do certificado"
                        >
                            <span className="impact-manager__preview-label">
                                Prévia do certificado
                            </span>

                            <div className="impact-manager__preview-card">
                                <div className="impact-manager__cert-stage">
                                    {activePreviewUrl &&
                                    !isEditingCertMissing ? (
                                        <img
                                            src={activePreviewUrl}
                                            alt={
                                                form.title.trim()
                                                    ? `Certificado de ${form.title.trim()}`
                                                    : 'Prévia do certificado'
                                            }
                                            className="impact-manager__cert-preview-img"
                                            onLoad={() => {
                                                if (
                                                    editingItem &&
                                                    !localPreviewUrl
                                                ) {
                                                    markCertificateAvailable(
                                                        editingItem.id
                                                    )
                                                }
                                            }}
                                            onError={() => {
                                                if (
                                                    editingItem &&
                                                    !localPreviewUrl
                                                ) {
                                                    markCertificateMissing(
                                                        editingItem.id
                                                    )
                                                }
                                            }}
                                        />
                                    ) : isEditingCertMissing ? (
                                        <div className="impact-manager__cert-empty impact-manager__cert-thumb-empty--missing">
                                            <WarningIcon />
                                            <span>
                                                Arquivo ausente no Storage
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="impact-manager__cert-empty">
                                            <CertificateIcon />
                                            <span>
                                                Sem imagem de certificado
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="impact-manager__cert-meta">
                                    <strong>
                                        {form.title.trim() ||
                                            'Título do reconhecimento'}
                                    </strong>
                                    <span>
                                        {form.organization.trim() ||
                                            'Instituição concedente'}{' '}
                                        {form.year ? `• ${form.year}` : ''}
                                    </span>
                                    {form.certificate_date.trim() && (
                                        <span>
                                            {form.certificate_date.trim()}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {isEditingCertMissing && (
                                <div
                                    className="impact-manager__inline-alert"
                                    role="alert"
                                >
                                    <WarningIcon />
                                    <span>
                                        O caminho{' '}
                                        <code>
                                            {editingItem.certificate_image_path}
                                        </code>{' '}
                                        não foi encontrado no bucket{' '}
                                        <code>
                                            {RECOGNITION_STORAGE_BUCKET}
                                        </code>
                                        . Envie um novo arquivo para substituir
                                        ou remova o vínculo abaixo.
                                    </span>
                                </div>
                            )}

                            {editingItem?.certificate_image_path && (
                                <button
                                    type="button"
                                    className="impact-manager__remove-cert-btn"
                                    onClick={() =>
                                        requestRemoveCertificate(editingItem)
                                    }
                                    disabled={saving || confirmBusy}
                                >
                                    Remover certificado atual
                                </button>
                            )}
                        </aside>
                    </div>

                    <div className="impact-manager__form-actions">
                        <button
                            type="submit"
                            className="impact-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar reconhecimento'}
                        </button>

                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={() => {
                                resetForm(recognitions)
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="impact-manager__listing">
                <div className="impact-manager__section-heading">
                    <div>
                        <h2>Prêmios e reconhecimentos cadastrados</h2>
                        <p>
                            Ordenados pela sequência oficial de exibição,
                            incluindo registros ativos e inativos.
                        </p>
                    </div>

                    <div className="impact-manager__section-actions">
                        <button
                            type="button"
                            className="impact-manager__cancel impact-manager__inline-refresh"
                            onClick={handleManualRefresh}
                            disabled={refreshing || loading}
                        >
                            <RefreshIcon />
                            <span>
                                {refreshing
                                    ? 'Atualizando...'
                                    : 'Atualizar listagem'}
                            </span>
                        </button>
                    </div>
                </div>

                {renderFilterBar({
                    search,
                    onSearchChange: setSearch,
                    searchPlaceholder:
                        'Buscar por título, instituição, ano, tipo ou detalhes...',
                    statusFilter,
                    onStatusFilterChange: setStatusFilter,
                })}

                {loading ? (
                    <p className="impact-manager__empty">
                        Carregando prêmios e reconhecimentos...
                    </p>
                ) : recognitions.length === 0 ? (
                    <div className="impact-manager__empty-state">
                        <strong>Nenhum reconhecimento cadastrado ainda.</strong>
                        <p>
                            Utilize o formulário acima para cadastrar o primeiro
                            prêmio, homenagem ou certificado.
                        </p>
                    </div>
                ) : filteredRecognitions.length === 0 ? (
                    <p className="impact-manager__empty">
                        Nenhum reconhecimento encontrado com os filtros
                        aplicados.
                    </p>
                ) : (
                    <div className="impact-manager__list">
                        {filteredRecognitions.map((item) => {
                            const isItemBusy = busyId === item.id
                            const hasCertPath = Boolean(
                                item.certificate_image_path
                            )
                            const certUrl = hasCertPath
                                ? getRecognitionImageUrl(
                                      item.certificate_image_path
                                  )
                                : null
                            const isMissingInStorage = Boolean(
                                hasCertPath && missingCertificates[item.id]
                            )

                            const indexInAll = sortedRecognitions.findIndex(
                                (entry) => entry.id === item.id
                            )
                            const isFirst = indexInAll <= 0
                            const isLast =
                                indexInAll < 0 ||
                                indexInAll >= sortedRecognitions.length - 1

                            const draftOrderValue =
                                orderDrafts[item.id] !== undefined
                                    ? orderDrafts[item.id]
                                    : String(item.display_order ?? 0)
                            const orderChanged =
                                draftOrderValue !==
                                String(item.display_order ?? 0)

                            return (
                                <article
                                    key={item.id}
                                    className={`impact-manager__item${
                                        item.is_active
                                            ? ''
                                            : ' impact-manager__item--inactive'
                                    }${
                                        editingId === item.id
                                            ? ' impact-manager__item--editing'
                                            : ''
                                    }`}
                                >
                                    <div className="impact-manager__cert-thumb-box">
                                        {certUrl && !isMissingInStorage ? (
                                            <img
                                                src={certUrl}
                                                alt={`Certificado de ${item.title}`}
                                                className="impact-manager__cert-thumb-img"
                                                onLoad={() =>
                                                    markCertificateAvailable(
                                                        item.id
                                                    )
                                                }
                                                onError={() =>
                                                    markCertificateMissing(
                                                        item.id
                                                    )
                                                }
                                            />
                                        ) : isMissingInStorage ? (
                                            <div className="impact-manager__cert-thumb-empty impact-manager__cert-thumb-empty--missing">
                                                <WarningIcon />
                                                <span>Indisponível</span>
                                            </div>
                                        ) : (
                                            <div className="impact-manager__cert-thumb-empty">
                                                <CertificateIcon />
                                                <span>Sem certificado</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="impact-manager__item-content">
                                        <div className="impact-manager__item-meta">
                                            <span
                                                className={
                                                    item.is_active
                                                        ? 'impact-manager__status impact-manager__status--active'
                                                        : 'impact-manager__status impact-manager__status--inactive'
                                                }
                                            >
                                                {item.is_active
                                                    ? 'Ativo'
                                                    : 'Inativo'}
                                            </span>

                                            <span className="impact-manager__chip impact-manager__chip--accent">
                                                {item.year}
                                            </span>

                                            {item.recognition_type && (
                                                <span className="impact-manager__chip">
                                                    {item.recognition_type}
                                                </span>
                                            )}

                                            <span className="impact-manager__chip">
                                                Ordem: {item.display_order ?? 0}
                                            </span>
                                        </div>

                                        <h3 className="impact-manager__item-title">
                                            {item.title}
                                        </h3>

                                        <p className="impact-manager__item-sub">
                                            {item.organization}
                                            {item.certificate_date
                                                ? ` • ${item.certificate_date}`
                                                : ''}
                                        </p>

                                        <p className="impact-manager__item-desc">
                                            {item.detail}
                                        </p>

                                        {isMissingInStorage && (
                                            <div
                                                className="impact-manager__inline-alert"
                                                role="alert"
                                            >
                                                <WarningIcon />
                                                <span>
                                                    Certificado cadastrado em{' '}
                                                    <code>
                                                        {
                                                            item.certificate_image_path
                                                        }
                                                    </code>{' '}
                                                    não está disponível no
                                                    bucket{' '}
                                                    <code>
                                                        {
                                                            RECOGNITION_STORAGE_BUCKET
                                                        }
                                                    </code>
                                                    . Envie uma nova imagem em{' '}
                                                    <strong>Editar</strong> ou
                                                    remova o vínculo do
                                                    certificado.
                                                </span>
                                            </div>
                                        )}

                                        <div className="impact-manager__item-controls">
                                            <div className="impact-manager__item-actions">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        startEditing(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        confirmBusy
                                                    }
                                                >
                                                    Editar
                                                </button>

                                                <button
                                                    type="button"
                                                    className={
                                                        item.is_active
                                                            ? undefined
                                                            : 'impact-manager__action-activate'
                                                    }
                                                    onClick={() =>
                                                        handleToggleActive(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        confirmBusy
                                                    }
                                                >
                                                    {item.is_active
                                                        ? 'Desativar'
                                                        : 'Ativar'}
                                                </button>

                                                {hasCertPath && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            requestRemoveCertificate(
                                                                item
                                                            )
                                                        }
                                                        disabled={
                                                            isItemBusy ||
                                                            saving ||
                                                            confirmBusy
                                                        }
                                                    >
                                                        Remover certificado
                                                    </button>
                                                )}

                                                {certUrl &&
                                                    !isMissingInStorage && (
                                                        <a
                                                            href={certUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                        >
                                                            Ver certificado
                                                        </a>
                                                    )}

                                                <button
                                                    type="button"
                                                    className="impact-manager__delete"
                                                    onClick={() =>
                                                        requestDelete(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        confirmBusy
                                                    }
                                                >
                                                    Excluir
                                                </button>
                                            </div>

                                            {renderOrderControls({
                                                itemName: item.title,
                                                isFirst,
                                                isLast,
                                                disabled:
                                                    isItemBusy ||
                                                    saving ||
                                                    confirmBusy,
                                                draftValue: draftOrderValue,
                                                orderChanged,
                                                busy: isItemBusy,
                                                onMoveUp: () =>
                                                    handleMoveRecognition(
                                                        item,
                                                        -1
                                                    ),
                                                onMoveDown: () =>
                                                    handleMoveRecognition(
                                                        item,
                                                        1
                                                    ),
                                                onDraftChange: (val) =>
                                                    setOrderDrafts((prev) => ({
                                                        ...prev,
                                                        [item.id]: val,
                                                    })),
                                                onApplyOrder: () =>
                                                    handleSaveInlineOrder(item),
                                            })}
                                        </div>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>
        </div>
    )
}
