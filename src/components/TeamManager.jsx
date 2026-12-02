import { useEffect, useMemo, useRef, useState } from 'react'
import {
    ALLOWED_NUCLEI,
    DEFAULT_PHOTO_POSITION,
    createTeamMember,
    deleteTeamMember,
    getTeamImageUrl,
    getTeamMembers,
    removeTeamPhoto,
    updateTeamMember,
    updateTeamMemberActive,
    updateTeamOrder,
} from '../lib/teamService'
import './TeamManager.css'

const NUCLEI = [
    {
        value: 'diretor',
        label: 'Núcleo Diretor',
        shortLabel: 'Diretor',
        description: 'Diretoria executiva e condução institucional do Coletivo.',
    },
    {
        value: 'gestor',
        label: 'Núcleo Gestor',
        shortLabel: 'Gestor',
        description: 'Coordenação de projetos, pessoas e captação de recursos.',
    },
    {
        value: 'operacional',
        label: 'Núcleo Operacional',
        shortLabel: 'Operacional',
        description: 'Mobilização territorial e execução das ações cotidianas.',
    },
]

const NUCLEUS_MAP = Object.fromEntries(
    NUCLEI.map((item) => [item.value, item])
)

const PHOTO_POSITION_PRESETS = [
    { label: 'Topo central', value: '50% 15%' },
    { label: 'Centro', value: '50% 50%' },
    { label: 'Topo esquerda', value: '35% 15%' },
    { label: 'Topo direita', value: '65% 15%' },
]

const ALLOWED_IMAGE_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024

function createEmptyForm(defaultNucleus = 'diretor', defaultOrder = '0') {
    return {
        name: '',
        role: '',
        nucleus: defaultNucleus,
        display_order: String(defaultOrder),
        is_active: true,
        photo_position: DEFAULT_PHOTO_POSITION,
    }
}

function parsePositionPercentages(position) {
    if (typeof position !== 'string') {
        return { x: 50, y: 15 }
    }

    const match = position
        .trim()
        .match(/^(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/)

    if (!match) {
        return { x: 50, y: 15 }
    }

    const clamp = (num) => Math.min(100, Math.max(0, Math.round(num)))

    return {
        x: clamp(Number(match[1])),
        y: clamp(Number(match[2])),
    }
}

function getNextOrderForNucleus(members, nucleus) {
    const nucleusMembers = members.filter((item) => item.nucleus === nucleus)

    if (!nucleusMembers.length) return 1

    const maxOrder = nucleusMembers.reduce(
        (max, item) =>
            typeof item.display_order === 'number' && item.display_order > max
                ? item.display_order
                : max,
        0
    )

    return maxOrder + 1
}

function compareCreatedAt(a, b) {
    const rawA = typeof a?.created_at === 'string' ? a.created_at : ''
    const rawB = typeof b?.created_at === 'string' ? b.created_at : ''
    const timeA = Date.parse(rawA)
    const timeB = Date.parse(rawB)

    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
        return timeA - timeB
    }

    if (rawA < rawB) return -1
    if (rawA > rawB) return 1
    return 0
}

function sortMembersInNucleus(list) {
    return [...list].sort((a, b) => {
        const orderA = Number.isInteger(a.display_order) ? a.display_order : 0
        const orderB = Number.isInteger(b.display_order) ? b.display_order : 0

        if (orderA !== orderB) return orderA - orderB

        return compareCreatedAt(a, b)
    })
}

function canShareSameOrder(prevItem, nextItem) {
    const prevTime = Date.parse(prevItem?.created_at || '')
    const nextTime = Date.parse(nextItem?.created_at || '')

    if (Number.isNaN(prevTime) || Number.isNaN(nextTime)) {
        return false
    }

    return prevTime < nextTime
}

function isValidOrderSequence(reordered, orders) {
    for (let i = 0; i < orders.length; i += 1) {
        if (!Number.isInteger(orders[i]) || orders[i] < 0) {
            return false
        }
    }

    for (let i = 0; i < reordered.length - 1; i += 1) {
        if (orders[i] > orders[i + 1]) return false

        if (
            orders[i] === orders[i + 1] &&
            !canShareSameOrder(reordered[i], reordered[i + 1])
        ) {
            return false
        }
    }

    return true
}

function extractChangedOrders(reordered, targetOrders) {
    const updates = []

    for (let i = 0; i < reordered.length; i += 1) {
        const currentOrder = Number.isInteger(reordered[i].display_order)
            ? reordered[i].display_order
            : 0

        if (targetOrders[i] !== currentOrder) {
            updates.push({
                id: reordered[i].id,
                display_order: targetOrders[i],
            })
        }
    }

    return updates
}

function buildStepMoveOrderUpdates(nucleusList, currentIndex, targetIndex) {
    const reordered = [...nucleusList]
    const [movedItem] = reordered.splice(currentIndex, 1)
    reordered.splice(targetIndex, 0, movedItem)

    const currentItem = nucleusList[currentIndex]
    const neighborItem = nucleusList[targetIndex]
    const currentOrder =
        Number.isInteger(currentItem.display_order) &&
        currentItem.display_order >= 0
            ? currentItem.display_order
            : 0
    const neighborOrder =
        Number.isInteger(neighborItem.display_order) &&
        neighborItem.display_order >= 0
            ? neighborItem.display_order
            : 0

    const baseOrders = reordered.map((entry) =>
        Number.isInteger(entry.display_order) && entry.display_order >= 0
            ? entry.display_order
            : 0
    )

    if (currentOrder !== neighborOrder) {
        const swappedOrders = [...baseOrders]
        swappedOrders[currentIndex] = currentOrder
        swappedOrders[targetIndex] = neighborOrder

        if (isValidOrderSequence(reordered, swappedOrders)) {
            return extractChangedOrders(reordered, swappedOrders)
        }
    }

    const forwardOrders = [...baseOrders]
    for (let i = 0; i < forwardOrders.length - 1; i += 1) {
        const minNext = canShareSameOrder(reordered[i], reordered[i + 1])
            ? forwardOrders[i]
            : forwardOrders[i] + 1

        if (forwardOrders[i + 1] < minNext) {
            forwardOrders[i + 1] = minNext
        }
    }

    const backwardOrders = [...baseOrders]
    for (let i = backwardOrders.length - 2; i >= 0; i -= 1) {
        const maxPrev = canShareSameOrder(reordered[i], reordered[i + 1])
            ? backwardOrders[i + 1]
            : backwardOrders[i + 1] - 1

        if (backwardOrders[i] > maxPrev) {
            backwardOrders[i] = maxPrev
        }
    }

    const forwardUpdates = extractChangedOrders(reordered, forwardOrders)

    if (isValidOrderSequence(reordered, backwardOrders)) {
        const backwardUpdates = extractChangedOrders(reordered, backwardOrders)

        if (backwardUpdates.length < forwardUpdates.length) {
            return backwardUpdates
        }
    }

    return forwardUpdates
}

function UserPlaceholderIcon() {
    return (
        <svg
            width="34"
            height="34"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-3.8 3.6-6.5 8-6.5s8 2.7 8 6.5" />
        </svg>
    )
}

function ArrowUpIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m18 15-6-6-6 6" />
        </svg>
    )
}

function ArrowDownIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m6 9 6 6 6-6" />
        </svg>
    )
}

function TrashAlertIcon() {
    return (
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            <line x1="10" x2="10" y1="11" y2="17" />
            <line x1="14" x2="14" y1="11" y2="17" />
        </svg>
    )
}

function ImageOffIcon() {
    return (
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <line x1="2" x2="22" y1="2" y2="22" />
            <path d="M10.41 10.41a2 2 0 1 1-2.83-2.83" />
            <line x1="13.5" x2="6" y1="13.5" y2="21" />
            <line x1="18" x2="21" y1="12" y2="15" />
            <path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59" />
            <path d="M21 15V5a2 2 0 0 0-2-2H9" />
        </svg>
    )
}

function EyeOffIcon() {
    return (
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
            <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
            <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
            <path d="m2 2 20 20" />
        </svg>
    )
}

function WarningTriangleIcon() {
    return (
        <svg
            width="19"
            height="19"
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

function ModalCloseIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
        </svg>
    )
}

export default function TeamManager() {
    const [members, setMembers] = useState([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [busyMemberId, setBusyMemberId] = useState(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshWarning, setRefreshWarning] = useState('')
    const [retryingRefresh, setRetryingRefresh] = useState(false)
    const [storageWarning, setStorageWarning] = useState(null)

    const [search, setSearch] = useState('')
    const [nucleusFilter, setNucleusFilter] = useState('all')
    const [statusFilter, setStatusFilter] = useState('all')

    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(() => createEmptyForm('diretor', '1'))
    const [orderAutoSynced, setOrderAutoSynced] = useState(true)
    const [imageFile, setImageFile] = useState(null)
    const [imageInputKey, setImageInputKey] = useState(0)
    const [brokenImages, setBrokenImages] = useState({})
    const [orderDrafts, setOrderDrafts] = useState({})

    const [confirmAction, setConfirmAction] = useState(null)
    const [confirmBusy, setConfirmBusy] = useState(false)
    const cancelModalButtonRef = useRef(null)

    useEffect(() => {
        let active = true

        async function initialize() {
            try {
                const data = await getTeamMembers({ includeInactive: true })
                if (!active) return
                const list = data || []
                setMembers(list)
                setForm((current) => ({
                    ...current,
                    display_order: String(
                        getNextOrderForNucleus(list, current.nucleus)
                    ),
                }))
            } catch (err) {
                console.error(err)
                if (active) {
                    setError('Não foi possível carregar os integrantes da equipe.')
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
    }, [])

    const imagePreviewUrl = useMemo(
        () => (imageFile ? URL.createObjectURL(imageFile) : null),
        [imageFile]
    )

    useEffect(() => {
        if (!imagePreviewUrl) return undefined

        return () => {
            URL.revokeObjectURL(imagePreviewUrl)
        }
    }, [imagePreviewUrl])

    useEffect(() => {
        if (!confirmAction) return undefined

        cancelModalButtonRef.current?.focus()
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        function handleKeyDown(event) {
            if (event.key === 'Escape' && !confirmBusy) {
                setConfirmAction(null)
            }
        }

        window.addEventListener('keydown', handleKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [confirmAction, confirmBusy])

    async function refreshMembers() {
        try {
            const data = await getTeamMembers({ includeInactive: true })
            const list = data || []
            setMembers(list)
            setBrokenImages({})
            setOrderDrafts({})
            setRefreshWarning('')
            return { ok: true, list }
        } catch (err) {
            console.error(err)
            return { ok: false, list: null }
        }
    }

    async function handleRetryRefresh() {
        if (retryingRefresh) return

        setRetryingRefresh(true)

        try {
            const result = await refreshMembers()

            if (!result.ok) {
                setRefreshWarning(
                    'Ainda não foi possível atualizar a listagem da equipe. Tente novamente em instantes ou recarregue a página.'
                )
            }
        } finally {
            setRetryingRefresh(false)
        }
    }

    const editingMember = useMemo(
        () => members.find((item) => item.id === editingId) || null,
        [members, editingId]
    )

    const membersByNucleusAll = useMemo(() => {
        const grouped = {
            diretor: [],
            gestor: [],
            operacional: [],
        }

        for (const item of members) {
            if (grouped[item.nucleus]) {
                grouped[item.nucleus].push(item)
            }
        }

        for (const key of ALLOWED_NUCLEI) {
            grouped[key] = sortMembersInNucleus(grouped[key])
        }

        return grouped
    }, [members])

    const filteredGroups = useMemo(() => {
        const searchText = search.toLowerCase().trim()

        return NUCLEI.filter(
            (nucleus) =>
                nucleusFilter === 'all' || nucleus.value === nucleusFilter
        ).map((nucleus) => {
            const allInNucleus = membersByNucleusAll[nucleus.value] || []
            const filtered = allInNucleus.filter((item) => {
                const matchesStatus =
                    statusFilter === 'all' ||
                    (statusFilter === 'active' && item.is_active) ||
                    (statusFilter === 'inactive' && !item.is_active)

                const matchesSearch =
                    !searchText ||
                    (item.name || '').toLowerCase().includes(searchText) ||
                    (item.role || '').toLowerCase().includes(searchText)

                return matchesStatus && matchesSearch
            })

            return {
                ...nucleus,
                totalInNucleus: allInNucleus.length,
                activeInNucleus: allInNucleus.filter((m) => m.is_active).length,
                members: filtered,
            }
        })
    }, [membersByNucleusAll, nucleusFilter, search, statusFilter])

    const totalFilteredCount = useMemo(
        () =>
            filteredGroups.reduce(
                (sum, group) => sum + group.members.length,
                0
            ),
        [filteredGroups]
    )

    const activeCount = useMemo(
        () => members.filter((item) => item.is_active).length,
        [members]
    )

    const inactiveCount = members.length - activeCount

    const existingEditingPhotoUrl = useMemo(() => {
        if (!editingMember) return null
        return getTeamImageUrl(
            editingMember.image_path || editingMember.thumb_path
        )
    }, [editingMember])

    const activePreviewUrl = imagePreviewUrl || existingEditingPhotoUrl
    const positionCoords = parsePositionPercentages(form.photo_position)

    function clearFeedback() {
        setError('')
        setSuccess('')
        setRefreshWarning('')
        setStorageWarning(null)
    }

    function applyPostMutationFeedback({
        successMessage,
        refreshFailedMessage,
        refreshResult,
        hasStorageWarning = false,
    }) {
        if (!refreshResult.ok) {
            setRefreshWarning(refreshFailedMessage)
            return
        }

        if (!hasStorageWarning) {
            setSuccess(successMessage)
        }
    }

    function captureCleanupWarning(message, storageCleanup) {
        if (!message && (!storageCleanup || storageCleanup.ok)) return false

        setStorageWarning({
            message:
                message ||
                'A operação no cadastro foi concluída, mas restaram arquivos pendentes no Storage.',
            pendingPaths: storageCleanup?.pendingPaths || [],
        })
        return true
    }

    function captureErrorWithCleanup(err, fallbackMessage) {
        setError(err?.message || fallbackMessage)

        if (err?.cleanupWarning || err?.pendingPaths?.length) {
            setStorageWarning({
                message:
                    err.cleanupWarning ||
                    'Não foi possível remover automaticamente os arquivos temporários no Storage.',
                pendingPaths: err.pendingPaths || [],
            })
        }
    }

    function resetForm(memberList = members, nucleus = 'diretor') {
        const nextOrder = getNextOrderForNucleus(memberList, nucleus)
        setEditingId(null)
        setForm(createEmptyForm(nucleus, nextOrder))
        setOrderAutoSynced(true)
        setImageFile(null)
        setImageInputKey((current) => current + 1)
    }

    function startEditing(item) {
        setEditingId(item.id)
        setForm({
            name: item.name || '',
            role: item.role || '',
            nucleus: ALLOWED_NUCLEI.includes(item.nucleus)
                ? item.nucleus
                : 'diretor',
            display_order: String(
                Number.isInteger(item.display_order) ? item.display_order : 0
            ),
            is_active: Boolean(item.is_active),
            photo_position: item.photo_position || DEFAULT_PHOTO_POSITION,
        })
        setOrderAutoSynced(false)
        setImageFile(null)
        setImageInputKey((current) => current + 1)
        clearFeedback()

        document
            .getElementById('team-editor')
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

        if (name === 'display_order') {
            setOrderAutoSynced(false)
            setForm((current) => ({
                ...current,
                display_order: value,
            }))
            return
        }

        if (name === 'nucleus') {
            setForm((current) => {
                const updated = {
                    ...current,
                    nucleus: value,
                }

                if (!editingId && orderAutoSynced) {
                    updated.display_order = String(
                        getNextOrderForNucleus(members, value)
                    )
                }

                return updated
            })
            return
        }

        setForm((current) => ({
            ...current,
            [name]: value,
        }))
    }

    function handlePositionSliderChange(axis, rawValue) {
        const nextValue = Math.min(100, Math.max(0, Number(rawValue) || 0))
        const nextX = axis === 'x' ? nextValue : positionCoords.x
        const nextY = axis === 'y' ? nextValue : positionCoords.y

        setForm((current) => ({
            ...current,
            photo_position: `${nextX}% ${nextY}%`,
        }))
    }

    function handleImageFileChange(event) {
        const selected = event.target.files?.[0] || null

        if (!selected) {
            setImageFile(null)
            return
        }

        if (
            !selected.type ||
            !ALLOWED_IMAGE_TYPES.includes(selected.type.toLowerCase())
        ) {
            setError('Formato não permitido. Use JPG, JPEG, PNG ou WebP.')
            setImageFile(null)
            setImageInputKey((current) => current + 1)
            return
        }

        if (!selected.size) {
            setError('O arquivo de imagem selecionado está vazio.')
            setImageFile(null)
            setImageInputKey((current) => current + 1)
            return
        }

        if (selected.size > MAX_IMAGE_SIZE_BYTES) {
            setError('A imagem deve ter no máximo 10 MB.')
            setImageFile(null)
            setImageInputKey((current) => current + 1)
            return
        }

        setError('')
        setImageFile(selected)
    }

    function clearSelectedImageFile() {
        setImageFile(null)
        setImageInputKey((current) => current + 1)
    }

    async function handleSubmit(event) {
        event.preventDefault()
        clearFeedback()

        const trimmedName = form.name.trim()
        const trimmedRole = form.role.trim()
        const trimmedPosition =
            form.photo_position.trim() || DEFAULT_PHOTO_POSITION

        if (trimmedName.length < 2) {
            setError('Informe o nome do integrante com pelo menos 2 caracteres.')
            return
        }

        if (trimmedName.length > 120) {
            setError('O nome pode ter no máximo 120 caracteres.')
            return
        }

        if (trimmedRole.length < 2) {
            setError(
                'Informe a função/cargo do integrante com pelo menos 2 caracteres.'
            )
            return
        }

        if (trimmedRole.length > 120) {
            setError('A função/cargo pode ter no máximo 120 caracteres.')
            return
        }

        if (!ALLOWED_NUCLEI.includes(form.nucleus)) {
            setError('Selecione um núcleo válido (Diretor, Gestor ou Operacional).')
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

        if (trimmedPosition.length > 40) {
            setError('A posição da fotografia pode ter no máximo 40 caracteres.')
            return
        }

        setSaving(true)

        try {
            const payload = {
                name: trimmedName,
                role: trimmedRole,
                nucleus: form.nucleus,
                display_order: parsedOrder,
                is_active: Boolean(form.is_active),
                photo_position: trimmedPosition,
            }

            if (editingId) {
                const result = await updateTeamMember(
                    editingId,
                    payload,
                    imageFile
                )
                const refreshResult = await refreshMembers()
                resetForm(
                    refreshResult.ok ? refreshResult.list : members,
                    payload.nucleus
                )

                const hasWarning = captureCleanupWarning(
                    result.warning,
                    result.storageCleanup
                )

                applyPostMutationFeedback({
                    successMessage: 'Integrante atualizado com sucesso!',
                    refreshFailedMessage:
                        'As alterações do integrante foram salvas no banco, mas não foi possível atualizar a listagem automaticamente.',
                    refreshResult,
                    hasStorageWarning: hasWarning,
                })
            } else {
                await createTeamMember(payload, imageFile)
                const refreshResult = await refreshMembers()
                resetForm(
                    refreshResult.ok ? refreshResult.list : members,
                    payload.nucleus
                )
                applyPostMutationFeedback({
                    successMessage: 'Integrante cadastrado com sucesso!',
                    refreshFailedMessage:
                        'Os dados do integrante foram salvos no banco, mas não foi possível atualizar a listagem automaticamente.',
                    refreshResult,
                })
            }
        } catch (err) {
            console.error(err)
            captureErrorWithCleanup(
                err,
                'Não foi possível salvar os dados do integrante.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function handleActivateMember(item) {
        if (busyMemberId || saving) return

        clearFeedback()
        setBusyMemberId(item.id)

        try {
            await updateTeamMemberActive(item.id, true)
            const refreshResult = await refreshMembers()

            if (editingId === item.id) {
                setForm((current) => ({ ...current, is_active: true }))
            }

            applyPostMutationFeedback({
                successMessage: `"${item.name}" foi ativado e voltará a aparecer no site.`,
                refreshFailedMessage: `O integrante "${item.name}" foi ativado no banco, mas não foi possível atualizar a listagem automaticamente.`,
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível ativar o integrante.')
        } finally {
            setBusyMemberId(null)
        }
    }

    async function handleSaveInlineOrder(item) {
        if (busyMemberId || saving) return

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
        setBusyMemberId(item.id)

        try {
            await updateTeamOrder(item.id, parsed)
            const refreshResult = await refreshMembers()

            if (editingId === item.id) {
                setForm((current) => ({
                    ...current,
                    display_order: String(parsed),
                }))
            }

            applyPostMutationFeedback({
                successMessage: `Ordem de "${item.name}" atualizada para ${parsed}.`,
                refreshFailedMessage: `A nova ordem (${parsed}) de "${item.name}" foi salva no banco, mas não foi possível atualizar a listagem automaticamente.`,
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível atualizar a ordenação.')
        } finally {
            setBusyMemberId(null)
        }
    }

    async function handleMoveInNucleus(item, direction) {
        if (busyMemberId || saving) return

        const nucleusList = membersByNucleusAll[item.nucleus] || []
        const currentIndex = nucleusList.findIndex(
            (entry) => entry.id === item.id
        )
        const targetIndex = currentIndex + direction

        if (
            currentIndex < 0 ||
            targetIndex < 0 ||
            targetIndex >= nucleusList.length
        ) {
            return
        }

        const updates = buildStepMoveOrderUpdates(
            nucleusList,
            currentIndex,
            targetIndex
        )

        if (!updates.length) return

        clearFeedback()
        setBusyMemberId(item.id)

        try {
            await updateTeamOrder(updates)
            const refreshResult = await refreshMembers()

            if (editingId && refreshResult.ok) {
                const updatedEdited = refreshResult.list.find(
                    (m) => m.id === editingId
                )
                if (updatedEdited) {
                    setForm((current) => ({
                        ...current,
                        display_order: String(updatedEdited.display_order ?? 0),
                    }))
                }
            }

            applyPostMutationFeedback({
                successMessage: 'Ordem atualizada com sucesso!',
                refreshFailedMessage:
                    'A nova ordenação foi salva no banco, mas não foi possível atualizar a listagem automaticamente.',
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível reordenar os integrantes.')
            const refreshResult = await refreshMembers()
            if (!refreshResult.ok) {
                setRefreshWarning(
                    'Além do erro ao reordenar, não foi possível recarregar a listagem atual da equipe.'
                )
            }
        } finally {
            setBusyMemberId(null)
        }
    }

    function openConfirmModal(type, member) {
        if (saving || busyMemberId || confirmBusy) return
        setConfirmAction({ type, member })
    }

    function closeConfirmModal() {
        if (confirmBusy) return
        setConfirmAction(null)
    }

    async function handleConfirmModalAction() {
        if (!confirmAction || confirmBusy) return

        const { type, member } = confirmAction
        setConfirmBusy(true)
        clearFeedback()

        try {
            if (type === 'deactivate') {
                await updateTeamMemberActive(member.id, false)
                const refreshResult = await refreshMembers()

                if (editingId === member.id) {
                    setForm((current) => ({ ...current, is_active: false }))
                }

                setConfirmAction(null)
                applyPostMutationFeedback({
                    successMessage: `"${member.name}" foi desativado e não aparecerá no site público.`,
                    refreshFailedMessage: `O integrante "${member.name}" foi desativado no banco, mas não foi possível atualizar a listagem automaticamente.`,
                    refreshResult,
                })
                return
            }

            if (type === 'remove-photo') {
                const result = await removeTeamPhoto(member.id)
                const refreshResult = await refreshMembers()

                if (editingId === member.id) {
                    clearSelectedImageFile()
                }

                setConfirmAction(null)

                const hasWarning = captureCleanupWarning(
                    result.warning,
                    result.storageCleanup
                )

                applyPostMutationFeedback({
                    successMessage: `Fotografia de "${member.name}" removida com sucesso. O cadastro foi mantido.`,
                    refreshFailedMessage: `A fotografia de "${member.name}" foi desvinculada no banco, mas não foi possível atualizar a listagem automaticamente.`,
                    refreshResult,
                    hasStorageWarning: hasWarning,
                })
                return
            }

            if (type === 'delete') {
                const result = await deleteTeamMember(member.id)
                const refreshResult = await refreshMembers()

                if (editingId === member.id) {
                    resetForm(
                        refreshResult.ok ? refreshResult.list : [],
                        'diretor'
                    )
                }

                setConfirmAction(null)

                const hasWarning = captureCleanupWarning(
                    result.warning,
                    result.storageCleanup
                )

                applyPostMutationFeedback({
                    successMessage: `Integrante "${member.name}" excluído definitivamente.`,
                    refreshFailedMessage: `O integrante "${member.name}" foi excluído do banco, mas não foi possível atualizar a listagem automaticamente.`,
                    refreshResult,
                    hasStorageWarning: hasWarning,
                })
            }
        } catch (err) {
            console.error(err)
            setConfirmAction(null)
            captureErrorWithCleanup(
                err,
                'Não foi possível concluir a operação solicitada.'
            )
        } finally {
            setConfirmBusy(false)
        }
    }

    function getModalContent() {
        if (!confirmAction) return null

        const { type, member } = confirmAction

        if (type === 'remove-photo') {
            return {
                variant: 'warning',
                eyebrow: 'Remover fotografia',
                title: 'Deseja remover a fotografia?',
                description:
                    'Apenas a imagem será removida do cadastro e do Storage. Nome, função, núcleo e ordem do integrante serão preservados.',
                confirmLabel: confirmBusy ? 'Removendo...' : 'Sim, remover foto',
                cancelLabel: 'Não',
                icon: <ImageOffIcon />,
                member,
            }
        }

        if (type === 'deactivate') {
            return {
                variant: 'warning',
                eyebrow: 'Desativar integrante',
                title: 'Deseja desativar este integrante?',
                description:
                    'O integrante deixará de aparecer no carrossel público do site, mas seu cadastro e fotografia permanecerão salvos no painel.',
                confirmLabel: confirmBusy ? 'Desativando...' : 'Desativar',
                cancelLabel: 'Cancelar',
                icon: <EyeOffIcon />,
                member,
            }
        }

        return {
            variant: 'danger',
            eyebrow: 'Confirmar exclusão',
            title: 'Deseja excluir o integrante?',
            description:
                'Essa ação remove definitivamente o cadastro e as fotografias associadas no Storage e não poderá ser desfeita.',
            confirmLabel: confirmBusy ? 'Excluindo...' : 'Sim, excluir',
            cancelLabel: 'Não',
            icon: <TrashAlertIcon />,
            member,
        }
    }

    const modalContent = getModalContent()

    return (
        <section className="team-manager">
            <header className="team-manager__header">
                <div>
                    <span className="team-manager__eyebrow">
                        MÓDULO EDITORIAL • FASE 2
                    </span>

                    <h1>Equipe do Coletivo</h1>

                    <p>
                        Gerencie os integrantes dos núcleos Diretor, Gestor e
                        Operacional exibidos no carrossel da página Nosso
                        Propósito.
                    </p>
                </div>

                <button
                    type="button"
                    className="team-manager__new-button"
                    onClick={() => {
                        resetForm(members, 'diretor')
                        clearFeedback()
                        document
                            .getElementById('team-editor')
                            ?.scrollIntoView({ behavior: 'smooth' })
                    }}
                >
                    + Novo integrante
                </button>
            </header>

            <div className="team-manager__stats">
                <article className="team-manager__stat">
                    <span>Total cadastrados</span>
                    <strong>{members.length}</strong>
                    <small>
                        {membersByNucleusAll.diretor.length} Diretor •{' '}
                        {membersByNucleusAll.gestor.length} Gestor •{' '}
                        {membersByNucleusAll.operacional.length} Operacional
                    </small>
                </article>

                <article className="team-manager__stat">
                    <span>Ativos no site</span>
                    <strong>{activeCount}</strong>
                    <small>Exibidos no carrossel público</small>
                </article>

                <article className="team-manager__stat">
                    <span>Inativos</span>
                    <strong>{inactiveCount}</strong>
                    <small>Ocultos na página pública</small>
                </article>
            </div>

            {error && (
                <div
                    className="team-manager__message team-manager__message--error"
                    role="alert"
                >
                    {error}
                </div>
            )}

            {storageWarning && (
                <div
                    className="team-manager__warning-box"
                    role="alert"
                >
                    <div className="team-manager__warning-top">
                        <div className="team-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>Pendência de limpeza no Storage</strong>
                        </div>
                        <button
                            type="button"
                            className="team-manager__warning-dismiss"
                            onClick={() => setStorageWarning(null)}
                            aria-label="Dispensar aviso de limpeza do Storage"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="team-manager__warning-text">
                        {storageWarning.message}
                    </p>

                    {storageWarning.pendingPaths.length > 0 && (
                        <div className="team-manager__warning-paths">
                            <span>
                                Caminhos pendentes no bucket{' '}
                                <code>site-media</code>:
                            </span>
                            <ul>
                                {storageWarning.pendingPaths.map((path) => (
                                    <li key={path}>
                                        <code>{path}</code>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {refreshWarning && (
                <div className="team-manager__warning-box" role="alert">
                    <div className="team-manager__warning-top">
                        <div className="team-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>
                                Dados salvos — falha ao atualizar a listagem
                            </strong>
                        </div>
                        <button
                            type="button"
                            className="team-manager__warning-dismiss"
                            onClick={() => setRefreshWarning('')}
                            aria-label="Dispensar aviso de atualização da listagem"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="team-manager__warning-text">
                        {refreshWarning}
                    </p>

                    <div>
                        <button
                            type="button"
                            className="team-manager__cancel"
                            onClick={handleRetryRefresh}
                            disabled={retryingRefresh}
                        >
                            {retryingRefresh
                                ? 'Atualizando listagem...'
                                : 'Tentar atualizar listagem'}
                        </button>
                    </div>
                </div>
            )}

            {success && (
                <div
                    className="team-manager__message team-manager__message--success"
                    role="status"
                >
                    {success}
                </div>
            )}

            <section className="team-manager__editor" id="team-editor">
                <div className="team-manager__section-heading">
                    <div>
                        <h2>
                            {editingId
                                ? 'Editar integrante'
                                : 'Cadastrar integrante'}
                        </h2>
                        <p>
                            {editingId
                                ? 'Atualize os dados, o enquadramento ou a fotografia do integrante.'
                                : 'Preencha os dados abaixo. A fotografia é opcional e pode ser adicionada ou trocada depois.'}
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="team-manager__cancel"
                            onClick={() => {
                                resetForm(members, 'diretor')
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="team-manager__editor-layout">
                        <div className="team-manager__form-grid">
                            <label className="team-manager__field team-manager__field--full">
                                <span>Nome completo *</span>
                                <input
                                    name="name"
                                    value={form.name}
                                    onChange={handleFieldChange}
                                    placeholder="Digite o nome do integrante"
                                    maxLength={120}
                                    required
                                />
                            </label>

                            <label className="team-manager__field team-manager__field--full">
                                <span>Função / Cargo *</span>
                                <input
                                    name="role"
                                    value={form.role}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Presidente, Coordenação de Projetos, Mobilizador Territorial"
                                    maxLength={120}
                                    required
                                />
                            </label>

                            <label className="team-manager__field">
                                <span>Núcleo *</span>
                                <select
                                    name="nucleus"
                                    value={form.nucleus}
                                    onChange={handleFieldChange}
                                    required
                                >
                                    {NUCLEI.map((nucleus) => (
                                        <option
                                            key={nucleus.value}
                                            value={nucleus.value}
                                        >
                                            {nucleus.label}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="team-manager__field">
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

                            <label className="team-manager__field">
                                <span>Ordem no núcleo *</span>
                                <input
                                    type="number"
                                    name="display_order"
                                    min="0"
                                    step="1"
                                    value={form.display_order}
                                    onChange={handleFieldChange}
                                    required
                                />
                                <small>
                                    Números menores aparecem primeiro dentro do
                                    núcleo (Diretor → Gestor → Operacional).
                                </small>
                            </label>

                            <label className="team-manager__field">
                                <span>Enquadramento da foto (CSS)</span>
                                <input
                                    name="photo_position"
                                    value={form.photo_position}
                                    onChange={handleFieldChange}
                                    placeholder={DEFAULT_PHOTO_POSITION}
                                    maxLength={40}
                                />
                                <small>
                                    Ex.: <code>50% 15%</code>. Você também pode
                                    ajustar pelos controles na prévia ao lado.
                                </small>
                            </label>

                            <div className="team-manager__field team-manager__field--full">
                                <label
                                    htmlFor="team-photo-input"
                                    className="team-manager__field-label"
                                >
                                    Fotografia{' '}
                                    {editingMember &&
                                    (editingMember.image_path ||
                                        editingMember.thumb_path)
                                        ? '(selecionar novo arquivo substitui a foto atual)'
                                        : '(opcional)'}
                                </label>
                                <input
                                    id="team-photo-input"
                                    key={imageInputKey}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleImageFileChange}
                                />
                                <small>
                                    JPG, JPEG, PNG ou WebP (máx. 10 MB). A foto
                                    é convertida e otimizada automaticamente em
                                    WebP com miniatura.
                                </small>

                                {imageFile && (
                                    <div className="team-manager__file-pill">
                                        <span>
                                            Arquivo selecionado:{' '}
                                            <strong>{imageFile.name}</strong>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={clearSelectedImageFile}
                                            disabled={saving}
                                        >
                                            Descartar arquivo
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <aside
                            className="team-manager__preview-panel"
                            aria-label="Prévia do cartão e enquadramento da fotografia"
                        >
                            <span className="team-manager__preview-label">
                                Prévia do recorte no carrossel (4 : 4,3)
                            </span>

                            <div className="team-manager__preview-card">
                                <div className="team-manager__preview-photo-wrap">
                                    {activePreviewUrl ? (
                                        <img
                                            src={activePreviewUrl}
                                            alt="Prévia da fotografia do integrante"
                                            className="team-manager__preview-photo"
                                            style={{
                                                objectPosition:
                                                    form.photo_position ||
                                                    DEFAULT_PHOTO_POSITION,
                                            }}
                                        />
                                    ) : (
                                        <div className="team-manager__preview-empty">
                                            <UserPlaceholderIcon />
                                            <span>Sem fotografia</span>
                                        </div>
                                    )}
                                </div>

                                <div className="team-manager__preview-meta">
                                    <span className="team-manager__preview-role">
                                        {form.role.trim() || 'Função / Cargo'}
                                    </span>
                                    <strong className="team-manager__preview-name">
                                        {form.name.trim() ||
                                            'Nome do integrante'}
                                    </strong>
                                    <span
                                        className={`team-manager__nucleus-badge team-manager__nucleus-badge--${form.nucleus}`}
                                    >
                                        {NUCLEUS_MAP[form.nucleus]?.label ||
                                            'Núcleo Diretor'}
                                    </span>
                                </div>
                            </div>

                            <div className="team-manager__position-controls">
                                <div className="team-manager__slider-row">
                                    <label htmlFor="team-pos-x">
                                        Horizontal ({positionCoords.x}%)
                                    </label>
                                    <input
                                        id="team-pos-x"
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={positionCoords.x}
                                        onChange={(event) =>
                                            handlePositionSliderChange(
                                                'x',
                                                event.target.value
                                            )
                                        }
                                    />
                                </div>

                                <div className="team-manager__slider-row">
                                    <label htmlFor="team-pos-y">
                                        Vertical ({positionCoords.y}%)
                                    </label>
                                    <input
                                        id="team-pos-y"
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={positionCoords.y}
                                        onChange={(event) =>
                                            handlePositionSliderChange(
                                                'y',
                                                event.target.value
                                            )
                                        }
                                    />
                                </div>

                                <div className="team-manager__presets">
                                    {PHOTO_POSITION_PRESETS.map((preset) => (
                                        <button
                                            key={preset.value}
                                            type="button"
                                            className={`team-manager__preset-btn${
                                                form.photo_position.trim() ===
                                                preset.value
                                                    ? ' team-manager__preset-btn--active'
                                                    : ''
                                            }`}
                                            onClick={() =>
                                                setForm((current) => ({
                                                    ...current,
                                                    photo_position:
                                                        preset.value,
                                                }))
                                            }
                                        >
                                            {preset.label}
                                        </button>
                                    ))}
                                </div>

                                {editingMember &&
                                    (editingMember.image_path ||
                                        editingMember.thumb_path) && (
                                        <button
                                            type="button"
                                            className="team-manager__remove-photo-btn"
                                            onClick={() =>
                                                openConfirmModal(
                                                    'remove-photo',
                                                    editingMember
                                                )
                                            }
                                            disabled={saving}
                                        >
                                            Remover fotografia atual
                                        </button>
                                    )}
                            </div>
                        </aside>
                    </div>

                    <div className="team-manager__form-actions">
                        <button
                            type="submit"
                            className="team-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar integrante'}
                        </button>

                        <button
                            type="button"
                            className="team-manager__cancel"
                            onClick={() => {
                                resetForm(members, 'diretor')
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="team-manager__listing">
                <div className="team-manager__section-heading">
                    <div>
                        <h2>Integrantes cadastrados</h2>
                        <p>
                            Organizados na sequência oficial de exibição:{' '}
                            <strong>Diretor → Gestor → Operacional</strong>.
                        </p>
                    </div>
                </div>

                <div className="team-manager__filters">
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar por nome ou função..."
                    />

                    <select
                        value={nucleusFilter}
                        onChange={(event) =>
                            setNucleusFilter(event.target.value)
                        }
                        aria-label="Filtrar por núcleo"
                    >
                        <option value="all">Todos os núcleos</option>
                        {NUCLEI.map((nucleus) => (
                            <option key={nucleus.value} value={nucleus.value}>
                                {nucleus.label}
                            </option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                        aria-label="Filtrar por situação"
                    >
                        <option value="all">Ativos e inativos</option>
                        <option value="active">Somente ativos</option>
                        <option value="inactive">Somente inativos</option>
                    </select>
                </div>

                {loading ? (
                    <p className="team-manager__empty">
                        Carregando integrantes da equipe...
                    </p>
                ) : members.length === 0 ? (
                    <div className="team-manager__empty-state">
                        <strong>Nenhum integrante cadastrado ainda.</strong>
                        <p>
                            Utilize o formulário acima para cadastrar os
                            integrantes dos núcleos Diretor, Gestor e
                            Operacional.
                        </p>
                    </div>
                ) : totalFilteredCount === 0 ? (
                    <p className="team-manager__empty">
                        Nenhum integrante encontrado com os filtros aplicados.
                    </p>
                ) : (
                    <div className="team-manager__groups">
                        {filteredGroups.map((group) => {
                            if (
                                nucleusFilter === 'all' &&
                                group.members.length === 0
                            ) {
                                return null
                            }

                            const fullNucleusList =
                                membersByNucleusAll[group.value] || []

                            return (
                                <div
                                    key={group.value}
                                    className="team-manager__group"
                                >
                                    <div className="team-manager__group-header">
                                        <div className="team-manager__group-title-row">
                                            <span
                                                className={`team-manager__nucleus-badge team-manager__nucleus-badge--${group.value}`}
                                            >
                                                {group.label}
                                            </span>
                                            <span className="team-manager__group-count">
                                                {group.members.length}{' '}
                                                {group.members.length === 1
                                                    ? 'integrante'
                                                    : 'integrantes'}
                                                {group.totalInNucleus > 0 &&
                                                    ` • ${group.activeInNucleus} ${
                                                        group.activeInNucleus ===
                                                        1
                                                            ? 'ativo'
                                                            : 'ativos'
                                                    }`}
                                            </span>
                                        </div>
                                        <p className="team-manager__group-desc">
                                            {group.description}
                                        </p>
                                    </div>

                                    {group.members.length === 0 ? (
                                        <p className="team-manager__group-empty">
                                            Nenhum integrante neste núcleo para
                                            o filtro atual.
                                        </p>
                                    ) : (
                                        <div className="team-manager__list">
                                            {group.members.map((item) => {
                                                const photoUrl =
                                                    getTeamImageUrl(
                                                        item.thumb_path ||
                                                            item.image_path
                                                    )
                                                const hasPhoto = Boolean(
                                                    item.image_path ||
                                                        item.thumb_path
                                                )
                                                const showPhoto =
                                                    Boolean(photoUrl) &&
                                                    !brokenImages[item.id]
                                                const isItemBusy =
                                                    busyMemberId === item.id

                                                const indexInNucleus =
                                                    fullNucleusList.findIndex(
                                                        (entry) =>
                                                            entry.id === item.id
                                                    )
                                                const isFirstInNucleus =
                                                    indexInNucleus <= 0
                                                const isLastInNucleus =
                                                    indexInNucleus < 0 ||
                                                    indexInNucleus >=
                                                        fullNucleusList.length -
                                                            1

                                                const draftOrderValue =
                                                    orderDrafts[item.id] !==
                                                    undefined
                                                        ? orderDrafts[item.id]
                                                        : String(
                                                              item.display_order ??
                                                                  0
                                                          )
                                                const orderChanged =
                                                    draftOrderValue !==
                                                    String(
                                                        item.display_order ?? 0
                                                    )

                                                return (
                                                    <article
                                                        key={item.id}
                                                        className={`team-manager__item${
                                                            item.is_active
                                                                ? ''
                                                                : ' team-manager__item--inactive'
                                                        }${
                                                            editingId ===
                                                            item.id
                                                                ? ' team-manager__item--editing'
                                                                : ''
                                                        }`}
                                                    >
                                                        <div className="team-manager__thumb-wrap">
                                                            {showPhoto ? (
                                                                <img
                                                                    src={
                                                                        photoUrl
                                                                    }
                                                                    alt={`Foto de ${item.name}`}
                                                                    className="team-manager__thumb"
                                                                    style={{
                                                                        objectPosition:
                                                                            item.photo_position ||
                                                                            DEFAULT_PHOTO_POSITION,
                                                                    }}
                                                                    loading="lazy"
                                                                    onError={() =>
                                                                        setBrokenImages(
                                                                            (
                                                                                prev
                                                                            ) => ({
                                                                                ...prev,
                                                                                [item.id]: true,
                                                                            })
                                                                        )
                                                                    }
                                                                />
                                                            ) : (
                                                                <div className="team-manager__thumb-empty">
                                                                    <UserPlaceholderIcon />
                                                                    <span>
                                                                        Sem foto
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div className="team-manager__item-content">
                                                            <div className="team-manager__item-meta">
                                                                <span
                                                                    className={
                                                                        item.is_active
                                                                            ? 'team-manager__status team-manager__status--active'
                                                                            : 'team-manager__status team-manager__status--inactive'
                                                                    }
                                                                >
                                                                    {item.is_active
                                                                        ? 'Ativo'
                                                                        : 'Inativo'}
                                                                </span>

                                                                <span
                                                                    className={`team-manager__nucleus-badge team-manager__nucleus-badge--${item.nucleus}`}
                                                                >
                                                                    {NUCLEUS_MAP[
                                                                        item
                                                                            .nucleus
                                                                    ]?.label ||
                                                                        item.nucleus}
                                                                </span>

                                                                <span className="team-manager__order-chip">
                                                                    Ordem:{' '}
                                                                    {item.display_order ??
                                                                        0}
                                                                </span>

                                                                {hasPhoto && (
                                                                    <span className="team-manager__pos-chip">
                                                                        Foco:{' '}
                                                                        {item.photo_position ||
                                                                            DEFAULT_PHOTO_POSITION}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <h3 className="team-manager__item-name">
                                                                {item.name}
                                                            </h3>

                                                            <p className="team-manager__item-role">
                                                                {item.role}
                                                            </p>

                                                            <div className="team-manager__item-controls">
                                                                <div className="team-manager__item-actions">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            startEditing(
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy
                                                                        }
                                                                    >
                                                                        Editar
                                                                    </button>

                                                                    {item.is_active ? (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openConfirmModal(
                                                                                    'deactivate',
                                                                                    item
                                                                                )
                                                                            }
                                                                            disabled={
                                                                                isItemBusy
                                                                            }
                                                                        >
                                                                            Desativar
                                                                        </button>
                                                                    ) : (
                                                                        <button
                                                                            type="button"
                                                                            className="team-manager__action-activate"
                                                                            onClick={() =>
                                                                                handleActivateMember(
                                                                                    item
                                                                                )
                                                                            }
                                                                            disabled={
                                                                                isItemBusy
                                                                            }
                                                                        >
                                                                            {isItemBusy
                                                                                ? 'Ativando...'
                                                                                : 'Ativar'}
                                                                        </button>
                                                                    )}

                                                                    {hasPhoto && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openConfirmModal(
                                                                                    'remove-photo',
                                                                                    item
                                                                                )
                                                                            }
                                                                            disabled={
                                                                                isItemBusy
                                                                            }
                                                                        >
                                                                            Remover
                                                                            foto
                                                                        </button>
                                                                    )}

                                                                    <button
                                                                        type="button"
                                                                        className="team-manager__delete"
                                                                        onClick={() =>
                                                                            openConfirmModal(
                                                                                'delete',
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy
                                                                        }
                                                                    >
                                                                        Excluir
                                                                    </button>
                                                                </div>

                                                                <div
                                                                    className="team-manager__order-controls"
                                                                    aria-label={`Controles de ordenação de ${item.name}`}
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        className="team-manager__order-arrow"
                                                                        onClick={() =>
                                                                            handleMoveInNucleus(
                                                                                item,
                                                                                -1
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            isFirstInNucleus
                                                                        }
                                                                        title="Mover para cima neste núcleo"
                                                                        aria-label={`Mover ${item.name} para cima`}
                                                                    >
                                                                        <ArrowUpIcon />
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        className="team-manager__order-arrow"
                                                                        onClick={() =>
                                                                            handleMoveInNucleus(
                                                                                item,
                                                                                1
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            isLastInNucleus
                                                                        }
                                                                        title="Mover para baixo neste núcleo"
                                                                        aria-label={`Mover ${item.name} para baixo`}
                                                                    >
                                                                        <ArrowDownIcon />
                                                                    </button>

                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        step="1"
                                                                        className="team-manager__order-input"
                                                                        value={
                                                                            draftOrderValue
                                                                        }
                                                                        onChange={(
                                                                            event
                                                                        ) =>
                                                                            setOrderDrafts(
                                                                                (
                                                                                    prev
                                                                                ) => ({
                                                                                    ...prev,
                                                                                    [item.id]:
                                                                                        event
                                                                                            .target
                                                                                            .value,
                                                                                })
                                                                            )
                                                                        }
                                                                        onKeyDown={(
                                                                            event
                                                                        ) => {
                                                                            if (
                                                                                event.key ===
                                                                                'Enter'
                                                                            ) {
                                                                                event.preventDefault()
                                                                                handleSaveInlineOrder(
                                                                                    item
                                                                                )
                                                                            }
                                                                        }}
                                                                        aria-label={`Número da ordem de ${item.name}`}
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving
                                                                        }
                                                                    />

                                                                    {orderChanged && (
                                                                        <button
                                                                            type="button"
                                                                            className="team-manager__order-save"
                                                                            onClick={() =>
                                                                                handleSaveInlineOrder(
                                                                                    item
                                                                                )
                                                                            }
                                                                            disabled={
                                                                                isItemBusy ||
                                                                                saving
                                                                            }
                                                                        >
                                                                            {isItemBusy
                                                                                ? '...'
                                                                                : 'Aplicar'}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </article>
                                                )
                                            })}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </section>

            {modalContent && (
                <div
                    className="team-manager__modal-backdrop"
                    onClick={closeConfirmModal}
                >
                    <div
                        className={`team-manager__modal team-manager__modal--${modalContent.variant}`}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="team-confirm-modal-title"
                        aria-describedby="team-confirm-modal-desc"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div
                            className="team-manager__modal-accent"
                            aria-hidden="true"
                        />

                        <div className="team-manager__modal-top">
                            <div className="team-manager__modal-icon">
                                {modalContent.icon}
                            </div>

                            <button
                                type="button"
                                className="team-manager__modal-close"
                                onClick={closeConfirmModal}
                                disabled={confirmBusy}
                                aria-label="Fechar janela de confirmação"
                            >
                                <ModalCloseIcon />
                            </button>
                        </div>

                        <div className="team-manager__modal-body">
                            <span className="team-manager__modal-eyebrow">
                                {modalContent.eyebrow}
                            </span>
                            <h3
                                id="team-confirm-modal-title"
                                className="team-manager__modal-title"
                            >
                                {modalContent.title}
                            </h3>
                            <p
                                id="team-confirm-modal-desc"
                                className="team-manager__modal-desc"
                            >
                                {modalContent.description}
                            </p>

                            <div className="team-manager__modal-preview">
                                <strong>{modalContent.member.name}</strong>
                                <span>
                                    {modalContent.member.role} •{' '}
                                    {NUCLEUS_MAP[modalContent.member.nucleus]
                                        ?.label || modalContent.member.nucleus}
                                </span>
                            </div>
                        </div>

                        <div className="team-manager__modal-actions">
                            <button
                                ref={cancelModalButtonRef}
                                type="button"
                                className="team-manager__modal-btn team-manager__modal-btn--cancel"
                                onClick={closeConfirmModal}
                                disabled={confirmBusy}
                            >
                                {modalContent.cancelLabel}
                            </button>

                            <button
                                type="button"
                                className={`team-manager__modal-btn team-manager__modal-btn--confirm team-manager__modal-btn--${modalContent.variant}`}
                                onClick={handleConfirmModalAction}
                                disabled={confirmBusy}
                            >
                                {modalContent.confirmLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    )
}
