import { useEffect, useMemo, useState } from 'react'
import {
    DEFAULT_IMPACT_PERIOD,
    createImpactStat,
    deleteImpactStat,
    getImpactStats,
    updateImpactStat,
    updateImpactStatActive,
    updateImpactStatsOrder,
} from '../lib/impactStatsService'

function createEmptyForm(defaultOrder = '1') {
    return {
        axis: '',
        value: '',
        prefix: '',
        suffix: '',
        label: '',
        period: DEFAULT_IMPACT_PERIOD,
        is_featured: false,
        display_order: String(defaultOrder),
        is_active: true,
    }
}

function formatMetricDisplay(prefix, value, suffix) {
    const cleanPrefix = typeof prefix === 'string' ? prefix.trim() : ''
    const cleanSuffix = typeof suffix === 'string' ? suffix.trim() : ''
    const numeric = Number(value)
    const formattedValue = Number.isInteger(numeric) && numeric >= 0
        ? numeric.toLocaleString('pt-BR')
        : '0'

    return `${cleanPrefix}${formattedValue}${cleanSuffix}`
}

function buildPayloadFromRecord(record, overrides = {}) {
    return {
        axis: record.axis,
        value: record.value,
        prefix: record.prefix ?? '',
        suffix: record.suffix ?? '',
        label: record.label,
        period: record.period || DEFAULT_IMPACT_PERIOD,
        is_featured: Boolean(record.is_featured),
        display_order: Number.isInteger(record.display_order)
            ? record.display_order
            : 0,
        is_active: Boolean(record.is_active),
        ...overrides,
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

function StarIcon() {
    return (
        <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
        >
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
    )
}

export default function ImpactStatsSection({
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

    const [stats, setStats] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [saving, setSaving] = useState(false)
    const [busyId, setBusyId] = useState(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshWarning, setRefreshWarning] = useState('')

    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(() => createEmptyForm('1'))
    const [orderDrafts, setOrderDrafts] = useState({})

    useEffect(() => {
        let active = true

        async function initialize() {
            try {
                const data = await getImpactStats({ includeInactive: true })
                if (!active) return
                const list = sortItems(data || [])
                setStats(list)
                setForm(createEmptyForm(getNextDisplayOrder(list)))
            } catch (err) {
                console.error(err)
                if (active) {
                    setError(
                        'Não foi possível carregar os indicadores de impacto.'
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

    const sortedStats = useMemo(() => sortItems(stats), [stats, sortItems])

    useEffect(() => {
        if (loading) return
        const activeCount = stats.filter((item) => item.is_active).length
        const featuredCount = stats.filter((item) => item.is_featured).length
        onSummaryChange('indicadores', {
            total: stats.length,
            active: activeCount,
            extra: featuredCount > 0 ? `${featuredCount} em destaque` : '',
            loaded: true,
        })
    }, [stats, loading, onSummaryChange])

    const filteredStats = useMemo(() => {
        const searchText = search.toLowerCase().trim()

        return sortedStats.filter((item) => {
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && item.is_active) ||
                (statusFilter === 'inactive' && !item.is_active)

            const metricText = formatMetricDisplay(
                item.prefix,
                item.value,
                item.suffix
            ).toLowerCase()

            const matchesSearch =
                !searchText ||
                (item.axis || '').toLowerCase().includes(searchText) ||
                (item.label || '').toLowerCase().includes(searchText) ||
                (item.period || '').toLowerCase().includes(searchText) ||
                metricText.includes(searchText)

            return matchesStatus && matchesSearch
        })
    }, [sortedStats, search, statusFilter])

    const currentFeaturedStat = useMemo(
        () => sortedStats.find((item) => item.is_featured) || null,
        [sortedStats]
    )

    function clearFeedback() {
        setError('')
        setSuccess('')
        setRefreshWarning('')
    }

    async function refreshStats() {
        try {
            const data = await getImpactStats({ includeInactive: true })
            const list = sortItems(data || [])
            setStats(list)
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
            const result = await refreshStats()
            if (!result.ok) {
                setError(
                    'Não foi possível atualizar a listagem de indicadores. Tente novamente.'
                )
            }
        } finally {
            setRefreshing(false)
        }
    }

    function resetForm(nextList = stats) {
        setEditingId(null)
        setForm(createEmptyForm(getNextDisplayOrder(nextList)))
    }

    function startEditing(item) {
        setEditingId(item.id)
        setForm({
            axis: item.axis || '',
            value:
                item.value !== undefined && item.value !== null
                    ? String(item.value)
                    : '0',
            prefix: item.prefix ?? '',
            suffix: item.suffix ?? '',
            label: item.label || '',
            period: item.period || DEFAULT_IMPACT_PERIOD,
            is_featured: Boolean(item.is_featured),
            display_order: String(
                Number.isInteger(item.display_order) ? item.display_order : 0
            ),
            is_active: Boolean(item.is_active),
        })
        clearFeedback()

        document
            .getElementById('impact-stats-editor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    function handleFieldChange(event) {
        const { name, value, type, checked } = event.target

        if (type === 'checkbox') {
            setForm((current) => ({
                ...current,
                [name]: checked,
            }))
            return
        }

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

    async function clearOtherFeaturedStats(excludeId = null) {
        const toClear = stats.filter(
            (item) => item.is_featured && item.id !== excludeId
        )
        const clearedRecords = []

        for (const prev of toClear) {
            await updateImpactStat(
                prev.id,
                buildPayloadFromRecord(prev, { is_featured: false })
            )
            clearedRecords.push(prev)
        }

        return clearedRecords
    }

    async function restoreClearedFeaturedStats(clearedRecords) {
        let allRestored = true

        for (const prev of clearedRecords) {
            try {
                await updateImpactStat(
                    prev.id,
                    buildPayloadFromRecord(prev, { is_featured: true })
                )
            } catch (restoreError) {
                console.error(
                    'Não foi possível restaurar o destaque anterior:',
                    restoreError
                )
                allRestored = false
            }
        }

        return allRestored
    }

    async function handleSubmit(event) {
        event.preventDefault()
        clearFeedback()

        const trimmedAxis = form.axis.trim()
        const trimmedLabel = form.label.trim()
        const trimmedPrefix = form.prefix.trim()
        const trimmedSuffix = form.suffix.trim()
        const trimmedPeriod = form.period.trim() || DEFAULT_IMPACT_PERIOD

        if (trimmedAxis.length < 2) {
            setError('Informe o eixo temático com pelo menos 2 caracteres.')
            return
        }

        if (trimmedLabel.length < 3) {
            setError(
                'Informe a descrição do indicador com pelo menos 3 caracteres.'
            )
            return
        }

        const parsedValue = Number(form.value)
        if (
            form.value === '' ||
            !Number.isInteger(parsedValue) ||
            parsedValue < 0
        ) {
            setError(
                'O valor do indicador deve ser um número inteiro maior ou igual a zero.'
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
        let clearedFeatured = []

        try {
            const payload = {
                axis: trimmedAxis,
                value: parsedValue,
                prefix: trimmedPrefix,
                suffix: trimmedSuffix,
                label: trimmedLabel,
                period: trimmedPeriod,
                is_featured: Boolean(form.is_featured),
                display_order: parsedOrder,
                is_active: Boolean(form.is_active),
            }

            if (payload.is_featured) {
                clearedFeatured = await clearOtherFeaturedStats(editingId)
            }

            if (editingId) {
                const updated = await updateImpactStat(editingId, payload)
                const refreshResult = await refreshStats()

                if (!refreshResult.ok && updated?.id) {
                    setStats((current) =>
                        sortItems(
                            current.map((item) => {
                                if (item.id === updated.id) return updated
                                if (
                                    payload.is_featured &&
                                    clearedFeatured.some(
                                        (prev) => prev.id === item.id
                                    )
                                ) {
                                    return { ...item, is_featured: false }
                                }
                                return item
                            })
                        )
                    )
                }

                resetForm(refreshResult.ok ? refreshResult.list : stats)

                if (!refreshResult.ok) {
                    setRefreshWarning(
                        'O indicador foi atualizado no banco, mas não foi possível sincronizar a listagem completa.'
                    )
                } else {
                    setSuccess(
                        clearedFeatured.length > 0
                            ? 'Indicador atualizado e definido como destaque único!'
                            : 'Indicador atualizado com sucesso!'
                    )
                }
            } else {
                const created = await createImpactStat(payload)
                const refreshResult = await refreshStats()

                if (!refreshResult.ok && created?.id) {
                    setStats((current) =>
                        sortItems([
                            ...current
                                .filter((item) => item.id !== created.id)
                                .map((item) =>
                                    payload.is_featured &&
                                    clearedFeatured.some(
                                        (prev) => prev.id === item.id
                                    )
                                        ? { ...item, is_featured: false }
                                        : item
                                ),
                            created,
                        ])
                    )
                }

                resetForm(refreshResult.ok ? refreshResult.list : stats)

                if (!refreshResult.ok) {
                    setRefreshWarning(
                        'O indicador foi cadastrado no banco, mas não foi possível sincronizar a listagem completa.'
                    )
                } else {
                    setSuccess(
                        clearedFeatured.length > 0
                            ? 'Indicador cadastrado e definido como destaque único!'
                            : 'Indicador cadastrado com sucesso!'
                    )
                }
            }
        } catch (err) {
            console.error(err)
            if (clearedFeatured.length > 0) {
                const restored =
                    await restoreClearedFeaturedStats(clearedFeatured)
                await refreshStats()
                setError(
                    restored
                        ? err.message ||
                              'Não foi possível salvar o indicador. O destaque anterior foi mantido.'
                        : `${err.message || 'Não foi possível salvar o indicador.'} Além disso, não foi possível restaurar automaticamente o destaque anterior.`
                )
            } else {
                setError(err.message || 'Não foi possível salvar o indicador.')
            }
        } finally {
            setSaving(false)
        }
    }

    async function handleSetFeatured(item) {
        if (busyId || saving || confirmBusy || item.is_featured) return

        clearFeedback()
        setBusyId(item.id)
        let clearedFeatured = []

        try {
            clearedFeatured = await clearOtherFeaturedStats(item.id)
            const updated = await updateImpactStat(
                item.id,
                buildPayloadFromRecord(item, { is_featured: true })
            )

            if (editingId === item.id) {
                setForm((current) => ({ ...current, is_featured: true }))
            } else if (
                editingId &&
                clearedFeatured.some((prev) => prev.id === editingId)
            ) {
                setForm((current) => ({ ...current, is_featured: false }))
            }

            const refreshResult = await refreshStats()

            if (!refreshResult.ok && updated?.id) {
                setStats((current) =>
                    sortItems(
                        current.map((entry) => {
                            if (entry.id === updated.id) return updated
                            if (
                                clearedFeatured.some(
                                    (prev) => prev.id === entry.id
                                )
                            ) {
                                return { ...entry, is_featured: false }
                            }
                            return entry
                        })
                    )
                )
                setRefreshWarning(
                    `"${item.axis}" foi destacado no banco, mas não foi possível recarregar a listagem completa.`
                )
            } else {
                setSuccess(
                    `"${item.axis}" agora é o indicador em destaque.`
                )
            }
        } catch (err) {
            console.error(err)
            if (clearedFeatured.length > 0) {
                await restoreClearedFeaturedStats(clearedFeatured)
                await refreshStats()
            }
            setError(
                err.message || 'Não foi possível definir o indicador em destaque.'
            )
        } finally {
            setBusyId(null)
        }
    }

    async function handleToggleActive(item) {
        if (busyId || saving || confirmBusy) return

        const nextActive = !item.is_active
        clearFeedback()
        setBusyId(item.id)

        try {
            const updated = await updateImpactStatActive(item.id, nextActive)

            if (updated?.id) {
                setStats((current) =>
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

            const refreshResult = await refreshStats()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    nextActive
                        ? `"${item.axis}" foi ativado no banco, mas não foi possível recarregar a listagem completa.`
                        : `"${item.axis}" foi desativado no banco, mas não foi possível recarregar a listagem completa.`
                )
            } else {
                setSuccess(
                    nextActive
                        ? `"${item.axis}" foi ativado e aparecerá no site.`
                        : `"${item.axis}" foi desativado e ficará oculto no site.`
                )
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível alterar a situação do indicador.'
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
            const updated = await updateImpactStatsOrder(item.id, parsed)

            if (updated?.id) {
                setStats((current) =>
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

            const refreshResult = await refreshStats()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    `A nova ordem (${parsed}) de "${item.axis}" foi salva no banco, mas não foi possível recarregar a listagem.`
                )
            } else {
                setSuccess(
                    `Ordem de "${item.axis}" atualizada para ${parsed}.`
                )
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível atualizar a ordem do indicador.'
            )
        } finally {
            setBusyId(null)
        }
    }

    async function handleMoveStat(item, direction) {
        if (busyId || saving || confirmBusy) return

        const currentIndex = sortedStats.findIndex(
            (entry) => entry.id === item.id
        )
        const targetIndex = currentIndex + direction

        if (
            currentIndex < 0 ||
            targetIndex < 0 ||
            targetIndex >= sortedStats.length
        ) {
            return
        }

        const updates = buildOrderMoveUpdates(
            sortedStats,
            currentIndex,
            targetIndex
        )

        if (!updates.length) return

        clearFeedback()
        setBusyId(item.id)

        try {
            const updatedRecords = await updateImpactStatsOrder(updates)

            if (Array.isArray(updatedRecords) && updatedRecords.length) {
                const updatedById = new Map(
                    updatedRecords.map((record) => [record.id, record])
                )
                setStats((current) =>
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

            const refreshResult = await refreshStats()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    'A nova ordenação foi salva no banco, mas não foi possível sincronizar a listagem completa.'
                )
            } else {
                setSuccess('Ordem dos indicadores atualizada com sucesso!')
            }
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível reordenar os indicadores.')
            const refreshResult = await refreshStats()
            if (!refreshResult.ok) {
                setRefreshWarning(
                    'Além do erro ao reordenar, não foi possível recarregar a listagem atual.'
                )
            }
        } finally {
            setBusyId(null)
        }
    }

    function requestDelete(item) {
        if (busyId || saving || confirmBusy) return

        onRequestConfirm({
            variant: 'danger',
            eyebrow: 'Confirmar exclusão',
            title: 'Deseja excluir este indicador de impacto?',
            description:
                'Essa ação remove definitivamente o indicador do banco de dados e não poderá ser desfeita.',
            previewTitle: `${formatMetricDisplay(item.prefix, item.value, item.suffix)} — ${item.axis}`,
            previewSubtitle: item.label,
            previewMeta: `Período: ${item.period || DEFAULT_IMPACT_PERIOD}`,
            confirmLabel: 'Sim, excluir',
            busyLabel: 'Excluindo...',
            cancelLabel: 'Não',
            iconType: 'trash',
            onConfirm: async () => {
                clearFeedback()
                try {
                    const result = await deleteImpactStat(item.id)
                    const deletedId = result?.deletedId || item.id
                    const remaining = stats.filter(
                        (entry) => entry.id !== deletedId
                    )
                    setStats(remaining)

                    if (editingId === deletedId) {
                        resetForm(remaining)
                    }

                    const refreshResult = await refreshStats()

                    if (!refreshResult.ok) {
                        setRefreshWarning(
                            `O indicador "${item.axis}" foi excluído do banco, mas não foi possível recarregar a listagem completa.`
                        )
                    } else {
                        setSuccess(
                            `Indicador "${item.axis}" excluído com sucesso!`
                        )
                    }
                } catch (err) {
                    console.error(err)
                    setError(
                        err.message || 'Não foi possível excluir o indicador.'
                    )
                }
            },
        })
    }

    return (
        <div>
            {renderFeedbackBanners({
                error,
                storageWarning: null,
                onDismissStorageWarning: () => {},
                refreshWarning,
                onDismissRefreshWarning: () => setRefreshWarning(''),
                onRetryRefresh: handleManualRefresh,
                refreshing,
                success,
            })}

            <section
                className="impact-manager__editor"
                id="impact-stats-editor"
            >
                <div className="impact-manager__section-heading">
                    <div>
                        <h2>
                            {editingId
                                ? 'Editar indicador de impacto'
                                : 'Novo indicador de impacto'}
                        </h2>
                        <p>
                            Cadastre ou atualize números de atendimento e
                            alcance exibidos na página de Impacto.
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={() => {
                                resetForm(stats)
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
                                <span>Eixo temático *</span>
                                <input
                                    name="axis"
                                    value={form.axis}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Soberania Alimentar, Cultura & Infância"
                                    maxLength={120}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Valor numérico *</span>
                                <input
                                    type="number"
                                    name="value"
                                    min="0"
                                    step="1"
                                    value={form.value}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: 1000"
                                    required
                                />
                                <small>
                                    Número inteiro maior ou igual a zero.
                                </small>
                            </label>

                            <label className="impact-manager__field">
                                <span>Período de referência *</span>
                                <input
                                    name="period"
                                    value={form.period}
                                    onChange={handleFieldChange}
                                    placeholder={DEFAULT_IMPACT_PERIOD}
                                    maxLength={40}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Prefixo (opcional)</span>
                                <input
                                    name="prefix"
                                    value={form.prefix}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: +"
                                    maxLength={16}
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Sufixo (opcional)</span>
                                <input
                                    name="suffix"
                                    value={form.suffix}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: %, mil"
                                    maxLength={24}
                                />
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
                                <span>Descrição do indicador *</span>
                                <textarea
                                    name="label"
                                    rows={3}
                                    value={form.label}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: famílias atendidas com distribuição de alimentos (sopão, cesta verde)"
                                    maxLength={320}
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
                                <label className="impact-manager__checkbox-box">
                                    <input
                                        type="checkbox"
                                        name="is_featured"
                                        checked={Boolean(form.is_featured)}
                                        onChange={handleFieldChange}
                                    />
                                    <span className="impact-manager__checkbox-text">
                                        <strong>
                                            Definir como indicador em destaque
                                        </strong>
                                        <span>
                                            Apenas um indicador fica em destaque
                                            por vez.
                                            {currentFeaturedStat &&
                                            currentFeaturedStat.id !== editingId
                                                ? ` Destaque atual: "${currentFeaturedStat.axis}" (será substituído automaticamente se esta opção ficar marcada).`
                                                : ''}
                                        </span>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <aside
                            className="impact-manager__preview-panel"
                            aria-label="Prévia do cartão de indicador"
                        >
                            <span className="impact-manager__preview-label">
                                Prévia do indicador
                            </span>

                            <div
                                className={`impact-manager__preview-card${
                                    form.is_featured
                                        ? ' impact-manager__preview-card--featured'
                                        : ''
                                }`}
                            >
                                <div className="impact-manager__stat-preview-body">
                                    <div className="impact-manager__item-meta">
                                        <span className="impact-manager__stat-preview-axis">
                                            {form.axis.trim() ||
                                                'Eixo temático'}
                                        </span>
                                        {form.is_featured && (
                                            <span className="impact-manager__badge-featured">
                                                <StarIcon />
                                                Destaque
                                            </span>
                                        )}
                                    </div>

                                    <strong className="impact-manager__stat-preview-value">
                                        {formatMetricDisplay(
                                            form.prefix,
                                            form.value,
                                            form.suffix
                                        )}
                                    </strong>

                                    <p className="impact-manager__stat-preview-label">
                                        {form.label.trim() ||
                                            'Descrição do impacto alcançado pelo Coletivo.'}
                                    </p>

                                    <div className="impact-manager__item-meta">
                                        <span className="impact-manager__chip">
                                            Período:{' '}
                                            {form.period.trim() ||
                                                DEFAULT_IMPACT_PERIOD}
                                        </span>
                                        <span className="impact-manager__chip">
                                            Ordem: {form.display_order || '0'}
                                        </span>
                                    </div>
                                </div>
                            </div>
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
                                    : 'Cadastrar indicador'}
                        </button>

                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={() => {
                                resetForm(stats)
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
                        <h2>Indicadores cadastrados</h2>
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
                        'Buscar por eixo, descrição, valor ou período...',
                    statusFilter,
                    onStatusFilterChange: setStatusFilter,
                })}

                {loading ? (
                    <p className="impact-manager__empty">
                        Carregando indicadores de impacto...
                    </p>
                ) : stats.length === 0 ? (
                    <div className="impact-manager__empty-state">
                        <strong>Nenhum indicador cadastrado ainda.</strong>
                        <p>
                            Utilize o formulário acima para cadastrar o primeiro
                            indicador de impacto do Coletivo.
                        </p>
                    </div>
                ) : filteredStats.length === 0 ? (
                    <p className="impact-manager__empty">
                        Nenhum indicador encontrado com os filtros aplicados.
                    </p>
                ) : (
                    <div className="impact-manager__list">
                        {filteredStats.map((item) => {
                            const isItemBusy = busyId === item.id
                            const indexInAll = sortedStats.findIndex(
                                (entry) => entry.id === item.id
                            )
                            const isFirst = indexInAll <= 0
                            const isLast =
                                indexInAll < 0 ||
                                indexInAll >= sortedStats.length - 1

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
                                        item.is_featured
                                            ? ' impact-manager__item--featured'
                                            : ''
                                    }${
                                        item.is_active
                                            ? ''
                                            : ' impact-manager__item--inactive'
                                    }${
                                        editingId === item.id
                                            ? ' impact-manager__item--editing'
                                            : ''
                                    }`}
                                >
                                    <div className="impact-manager__stat-metric">
                                        <strong>
                                            {formatMetricDisplay(
                                                item.prefix,
                                                item.value,
                                                item.suffix
                                            )}
                                        </strong>
                                        <span>
                                            {item.period ||
                                                DEFAULT_IMPACT_PERIOD}
                                        </span>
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

                                            {item.is_featured && (
                                                <span className="impact-manager__badge-featured">
                                                    <StarIcon />
                                                    Em destaque
                                                </span>
                                            )}

                                            <span className="impact-manager__chip">
                                                Ordem: {item.display_order ?? 0}
                                            </span>
                                        </div>

                                        <h3 className="impact-manager__item-title">
                                            {item.axis}
                                        </h3>

                                        <p className="impact-manager__item-desc">
                                            {item.label}
                                        </p>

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

                                                {!item.is_featured && (
                                                    <button
                                                        type="button"
                                                        className="impact-manager__action-feature"
                                                        onClick={() =>
                                                            handleSetFeatured(
                                                                item
                                                            )
                                                        }
                                                        disabled={
                                                            isItemBusy ||
                                                            saving ||
                                                            confirmBusy
                                                        }
                                                    >
                                                        Destacar
                                                    </button>
                                                )}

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
                                                itemName: item.axis,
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
                                                    handleMoveStat(item, -1),
                                                onMoveDown: () =>
                                                    handleMoveStat(item, 1),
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
