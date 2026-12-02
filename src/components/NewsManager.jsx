
import { useEffect, useMemo, useRef, useState } from 'react'
import {
    createNews,
    deleteNews,
    getNews,
    getNewsImageUrl,
    updateNews,
    updateNewsStatus,
} from '../lib/newsService'
import './NewsManager.css'

const PUBLICATION_TYPES = [
    { value: 'external', label: 'Notícia externa' },
    { value: 'internal', label: 'Publicação própria' },
]

const CATEGORIES = [
    'Reportagens',
    'Entrevistas',
    'Reconhecimentos',
    'Eventos',
    'Outras notícias',
]

const EMPTY_FORM = {
    publication_type: 'external',
    title: '',
    subtitle: '',
    content: '',
    source: '',
    category: 'Reportagens',
    url: '',
    published_on: new Date().toISOString().slice(0, 10),
    status: 'draft',
}

function formatDate(date) {
    if (!date) return ''

    return new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR')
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

export default function NewsManager() {
    const [news, setNews] = useState([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState('all')
    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(EMPTY_FORM)
    const [imageFile, setImageFile] = useState(null)
    const [imageInputKey, setImageInputKey] = useState(0)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [deleting, setDeleting] = useState(false)
    const cancelDeleteButtonRef = useRef(null)

    async function loadNews() {
        setLoading(true)
        setError('')

        try {
            const data = await getNews()
            setNews(data || [])
        } catch (err) {
            console.error(err)
            setError('Não foi possível carregar as notícias.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadNews()
    }, [])

    useEffect(() => {
        if (!deleteTarget) return undefined

        cancelDeleteButtonRef.current?.focus()
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        function handleKeyDown(event) {
            if (event.key === 'Escape' && !deleting) {
                setDeleteTarget(null)
            }
        }

        window.addEventListener('keydown', handleKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [deleteTarget, deleting])

    const filteredNews = useMemo(() => {
        return news.filter((item) => {
            const matchesFilter =
                filter === 'all' || item.status === filter

            const searchText = search.toLowerCase().trim()

            const matchesSearch =
                !searchText ||
                (item.title || '').toLowerCase().includes(searchText) ||
                (item.source || '').toLowerCase().includes(searchText)

            return matchesFilter && matchesSearch
        })
    }, [news, filter, search])

    const publishedCount = news.filter(
        (item) => item.status === 'published'
    ).length

    const draftCount = news.filter(
        (item) => item.status === 'draft'
    ).length

    const isInternal = form.publication_type === 'internal'

    function handleChange(event) {
        const { name, value } = event.target

        setForm((current) => ({
            ...current,
            [name]: value,
        }))
    }

    function resetForm() {
        setForm(EMPTY_FORM)
        setEditingId(null)
        setImageFile(null)
        setImageInputKey((current) => current + 1)
    }

    function startEditing(item) {
        setEditingId(item.id)

        setForm({
            publication_type:
                item.publication_type === 'internal' ? 'internal' : 'external',
            title: item.title || '',
            subtitle: item.subtitle || '',
            content: item.content || '',
            source: item.source || '',
            category: item.category || 'Reportagens',
            url: item.url || '',
            published_on: item.published_on || '',
            status: item.status || 'draft',
        })

        setImageFile(null)
        setImageInputKey((current) => current + 1)

        setError('')
        setSuccess('')

        document
            .getElementById('news-editor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    async function handleSubmit(event) {
        event.preventDefault()

        setError('')
        setSuccess('')

        const publicationType = form.publication_type

        if (!['external', 'internal'].includes(publicationType)) {
            setError('Selecione um tipo de publicação válido.')
            return
        }

        const isInternalPublication = publicationType === 'internal'
        const trimmedTitle = form.title.trim()
        const trimmedSubtitle = form.subtitle.trim()
        const trimmedContent = form.content.trim()
        const trimmedSource = form.source.trim()
        const trimmedCategory = form.category.trim()
        const trimmedUrl = form.url.trim()

        if (trimmedTitle.length < 5) {
            setError('O título precisa ter pelo menos 5 caracteres.')
            return
        }

        if (trimmedTitle.length > 200) {
            setError('O título pode ter no máximo 200 caracteres.')
            return
        }

        if (trimmedSource.length < 2) {
            setError('Informe uma fonte com pelo menos 2 caracteres.')
            return
        }

        if (trimmedSource.length > 120) {
            setError('A fonte pode ter no máximo 120 caracteres.')
            return
        }

        if (isInternalPublication) {
            if (trimmedSubtitle.length > 300) {
                setError('O subtítulo pode ter no máximo 300 caracteres.')
                return
            }

            if (!trimmedContent) {
                setError('Informe o texto da publicação.')
                return
            }
        } else {
            if (!/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
                setError(
                    'Informe uma URL válida começando com http:// ou https://.'
                )
                return
            }

            if (trimmedUrl.length > 600) {
                setError('A URL pode ter no máximo 600 caracteres.')
                return
            }
        }

        if (trimmedCategory.length > 40) {
            setError('A categoria pode ter no máximo 40 caracteres.')
            return
        }

        if (!form.published_on) {
            setError('Informe a data da notícia.')
            return
        }

        if (imageFile && !imageFile.type.startsWith('image/')) {
            setError('Selecione um arquivo de imagem válido.')
            return
        }

        setSaving(true)

        try {
            const payload = {
                publication_type: publicationType,
                title: trimmedTitle,
                subtitle: isInternalPublication ? trimmedSubtitle || null : null,
                content: isInternalPublication ? trimmedContent : null,
                source: trimmedSource,
                category: trimmedCategory,
                url: isInternalPublication ? null : trimmedUrl,
                published_on: form.published_on,
                status: form.status,
            }

            if (editingId) {
                await updateNews(editingId, payload, imageFile)
                setSuccess('Notícia atualizada com sucesso!')
            } else {
                await createNews(payload, imageFile)
                setSuccess('Notícia cadastrada com sucesso!')
            }

            resetForm()
            await loadNews()
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível salvar a notícia.')
        } finally {
            setSaving(false)
        }
    }

    async function handleStatus(item) {
        const newStatus =
            item.status === 'published' ? 'draft' : 'published'

        const action =
            newStatus === 'published'
                ? 'publicar'
                : 'retirar a publicação de'

        const confirmed = window.confirm(
            `Deseja ${action} esta notícia?`
        )

        if (!confirmed) return

        setError('')
        setSuccess('')

        try {
            await updateNewsStatus(item.id, newStatus)
            setSuccess(
                newStatus === 'published'
                    ? 'Notícia publicada com sucesso!'
                    : 'Notícia voltou para rascunho.'
            )
            await loadNews()
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível alterar o status.')
        }
    }

    function openDeleteModal(item) {
        setDeleteTarget(item)
    }

    function closeDeleteModal() {
        if (deleting) return
        setDeleteTarget(null)
    }

    async function confirmDelete() {
        if (!deleteTarget || deleting) return

        const item = deleteTarget
        setDeleting(true)
        setError('')
        setSuccess('')

        try {
            await deleteNews(item.id)

            if (editingId === item.id) {
                resetForm()
            }

            setDeleteTarget(null)
            setSuccess('Notícia excluída com sucesso!')
            await loadNews()
        } catch (err) {
            console.error(err)
            setDeleteTarget(null)
            setError(err.message || 'Não foi possível excluir a notícia.')
        } finally {
            setDeleting(false)
        }
    }

    return (
        <section className="news-manager">
            <header className="news-manager__header">
                <div>
                    <span className="news-manager__eyebrow">
                        MÓDULO EDITORIAL
                    </span>

                    <h1>Gerenciador de notícias</h1>

                    <p>
                        Cadastre, edite e gerencie as matérias exibidas na
                        seção Na Mídia do site.
                    </p>
                </div>

                <button
                    type="button"
                    className="news-manager__new-button"
                    onClick={() => {
                        resetForm()
                        setError('')
                        setSuccess('')
                        document
                            .getElementById('news-editor')
                            ?.scrollIntoView({ behavior: 'smooth' })
                    }}
                >
                    + Nova notícia
                </button>
            </header>

            <div className="news-manager__stats">
                <article className="news-manager__stat">
                    <span>Total de notícias</span>
                    <strong>{news.length}</strong>
                </article>

                <article className="news-manager__stat">
                    <span>Publicadas</span>
                    <strong>{publishedCount}</strong>
                </article>

                <article className="news-manager__stat">
                    <span>Rascunhos</span>
                    <strong>{draftCount}</strong>
                </article>
            </div>

            {error && (
                <div className="news-manager__message news-manager__message--error">
                    {error}
                </div>
            )}

            {success && (
                <div className="news-manager__message news-manager__message--success">
                    {success}
                </div>
            )}

            <section
                className="news-manager__editor"
                id="news-editor"
            >
                <div className="news-manager__section-heading">
                    <div>
                        <h2>
                            {editingId ? 'Editar notícia' : 'Cadastrar notícia'}
                        </h2>
                        <p>
                            Preencha os dados da matéria abaixo.
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="news-manager__cancel"
                            onClick={resetForm}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="news-manager__form-grid">
                        <label className="news-manager__field news-manager__field--full">
                            <span>Tipo de publicação *</span>
                            <select
                                name="publication_type"
                                value={form.publication_type}
                                onChange={handleChange}
                                required
                            >
                                {PUBLICATION_TYPES.map((type) => (
                                    <option key={type.value} value={type.value}>
                                        {type.label}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="news-manager__field news-manager__field--full">
                            <span>Título da notícia *</span>
                            <input
                                name="title"
                                value={form.title}
                                onChange={handleChange}
                                placeholder="Digite o título da matéria"
                                maxLength={200}
                                required
                            />
                        </label>

                        {isInternal && (
                            <label className="news-manager__field news-manager__field--full">
                                <span>Subtítulo</span>
                                <input
                                    name="subtitle"
                                    value={form.subtitle}
                                    onChange={handleChange}
                                    placeholder="Resumo ou linha fina opcional da publicação"
                                    maxLength={300}
                                />
                            </label>
                        )}

                        <label className="news-manager__field">
                            <span>Fonte *</span>
                            <input
                                name="source"
                                value={form.source}
                                onChange={handleChange}
                                placeholder={
                                    isInternal
                                        ? 'Ex.: Coletivo Mulheres Negras'
                                        : 'Ex.: Agência Brasil'
                                }
                                maxLength={120}
                                required
                            />
                        </label>

                        <label className="news-manager__field">
                            <span>Categoria *</span>
                            <select
                                name="category"
                                value={form.category}
                                onChange={handleChange}
                                required
                            >
                                {CATEGORIES.map((category) => (
                                    <option key={category} value={category}>
                                        {category}
                                    </option>
                                ))}
                            </select>
                        </label>

                        {isInternal ? (
                            <label className="news-manager__field news-manager__field--full">
                                <span>Texto da publicação *</span>
                                <textarea
                                    name="content"
                                    value={form.content}
                                    onChange={handleChange}
                                    placeholder="Escreva o texto completo da publicação..."
                                    rows={10}
                                    required
                                />
                            </label>
                        ) : (
                            <label className="news-manager__field news-manager__field--full">
                                <span>Link da matéria *</span>
                                <input
                                    type="url"
                                    name="url"
                                    value={form.url}
                                    onChange={handleChange}
                                    placeholder="https://..."
                                    maxLength={600}
                                    required
                                />
                            </label>
                        )}

                        <label className="news-manager__field">
                            <span>Data de publicação *</span>
                            <input
                                type="date"
                                name="published_on"
                                value={form.published_on}
                                onChange={handleChange}
                                required
                            />
                        </label>

                        <label className="news-manager__field">
                            <span>Status *</span>
                            <select
                                name="status"
                                value={form.status}
                                onChange={handleChange}
                                required
                            >
                                <option value="draft">Rascunho</option>
                                <option value="published">Publicada</option>
                            </select>
                        </label>

                        <label className="news-manager__field news-manager__field--full">
                            <span>Imagem da notícia</span>
                            <input
                                key={imageInputKey}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(event) => {
                                    setImageFile(event.target.files?.[0] || null)
                                }}
                            />
                            <small>
                                JPG, PNG ou WebP. Máximo de 10 MB. A imagem será
                                convertida e otimizada automaticamente.
                            </small>
                        </label>
                    </div>

                    <div className="news-manager__form-actions">
                        <button
                            type="submit"
                            className="news-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar notícia'}
                        </button>

                        <button
                            type="button"
                            className="news-manager__cancel"
                            onClick={resetForm}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="news-manager__listing">
                <div className="news-manager__section-heading">
                    <div>
                        <h2>Notícias cadastradas</h2>
                        <p>Gerencie as matérias do coletivo.</p>
                    </div>
                </div>

                <div className="news-manager__filters">
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar por título ou fonte..."
                    />

                    <select
                        value={filter}
                        onChange={(event) => setFilter(event.target.value)}
                    >
                        <option value="all">Todas as notícias</option>
                        <option value="published">Publicadas</option>
                        <option value="draft">Rascunhos</option>
                    </select>
                </div>

                {loading ? (
                    <p className="news-manager__empty">
                        Carregando notícias...
                    </p>
                ) : filteredNews.length === 0 ? (
                    <p className="news-manager__empty">
                        Nenhuma notícia encontrada.
                    </p>
                ) : (
                    <div className="news-manager__list">
                        {filteredNews.map((item) => {
                            const imageUrl = getNewsImageUrl(
                                item.thumb_path || item.image_path
                            )

                            return (
                                <article
                                    className="news-manager__item"
                                    key={item.id}
                                >
                                    {imageUrl ? (
                                        <img
                                            src={imageUrl}
                                            alt=""
                                            className="news-manager__image"
                                        />
                                    ) : (
                                        <div className="news-manager__image news-manager__image--empty">
                                            Sem imagem
                                        </div>
                                    )}

                                    <div className="news-manager__item-content">
                                        <div className="news-manager__item-meta">
                                            <span
                                                className={
                                                    item.status === 'published'
                                                        ? 'news-manager__status news-manager__status--published'
                                                        : 'news-manager__status news-manager__status--draft'
                                                }
                                            >
                                                {item.status === 'published'
                                                    ? 'Publicada'
                                                    : 'Rascunho'}
                                            </span>

                                            <span
                                                className={
                                                    item.publication_type === 'internal'
                                                        ? 'news-manager__type news-manager__type--internal'
                                                        : 'news-manager__type news-manager__type--external'
                                                }
                                            >
                                                {item.publication_type === 'internal'
                                                    ? 'Publicação própria'
                                                    : 'Notícia externa'}
                                            </span>

                                            <span>{item.category}</span>
                                            <span>{formatDate(item.published_on)}</span>
                                        </div>

                                        <h3>{item.title}</h3>

                                        <p>
                                            Fonte: {item.source}
                                        </p>

                                        <div className="news-manager__item-actions">
                                            <button
                                                type="button"
                                                onClick={() => startEditing(item)}
                                            >
                                                Editar
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => handleStatus(item)}
                                            >
                                                {item.status === 'published'
                                                    ? 'Retirar publicação'
                                                    : 'Publicar'}
                                            </button>

                                            <button
                                                type="button"
                                                className="news-manager__delete"
                                                onClick={() => openDeleteModal(item)}
                                            >
                                                Excluir
                                            </button>

                                            {item.publication_type !== 'internal' &&
                                                item.url && (
                                                    <a
                                                        href={item.url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                    >
                                                        Ver matéria
                                                    </a>
                                                )}
                                        </div>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>

            {deleteTarget && (
                <div
                    className="news-manager__modal-backdrop"
                    onClick={closeDeleteModal}
                >
                    <div
                        className="news-manager__modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-news-modal-title"
                        aria-describedby="delete-news-modal-desc"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="news-manager__modal-accent" aria-hidden="true" />

                        <div className="news-manager__modal-top">
                            <div className="news-manager__modal-icon">
                                <TrashAlertIcon />
                            </div>

                            <button
                                type="button"
                                className="news-manager__modal-close"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                                aria-label="Fechar janela de confirmação"
                            >
                                <ModalCloseIcon />
                            </button>
                        </div>

                        <div className="news-manager__modal-body">
                            <span className="news-manager__modal-eyebrow">
                                Confirmar exclusão
                            </span>
                            <h3
                                id="delete-news-modal-title"
                                className="news-manager__modal-title"
                            >
                                Deseja excluir a notícia?
                            </h3>
                            <p
                                id="delete-news-modal-desc"
                                className="news-manager__modal-desc"
                            >
                                Essa ação remove a matéria permanentemente e não poderá ser desfeita.
                            </p>

                            <div className="news-manager__modal-preview">
                                <strong>{deleteTarget.title}</strong>
                                {deleteTarget.source && (
                                    <span>Fonte: {deleteTarget.source}</span>
                                )}
                            </div>
                        </div>

                        <div className="news-manager__modal-actions">
                            <button
                                ref={cancelDeleteButtonRef}
                                type="button"
                                className="news-manager__modal-btn news-manager__modal-btn--no"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                            >
                                Não
                            </button>

                            <button
                                type="button"
                                className="news-manager__modal-btn news-manager__modal-btn--yes"
                                onClick={confirmDelete}
                                disabled={deleting}
                            >
                                {deleting ? 'Excluindo...' : 'Sim'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    )
}
