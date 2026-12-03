
import { useEffect, useState } from 'react'
import { useAuth } from './context/AuthContext'
import logoBranca from './assets/logomarca.png'
import logoPreta from './assets/logo-preta.png'
import './App.css'
import NewsManager from './components/NewsManager'
import TeamManager from './components/TeamManager'
import PartnersManager from './components/PartnersManager'
import ImpactManager from './components/ImpactManager'

const NAV_SECTIONS = [
  {
    id: 'visao-geral',
    label: 'Visão Geral',
    tag: null,
    title: 'Visão Geral do Painel',
    description:
      'Acompanhe o status da sua sessão e acesse os módulos editoriais do site do Coletivo Mulheres Negras da Periferia.',
  },
  {
    id: 'noticias',
    label: 'Notícias',
    tag: 'Fase 1',
    isNext: true,
    title: 'Gerenciador de Notícias (Na Mídia)',
    description:
      'Cadastre, edite, publique e exclua matérias com upload automático de foto otimizada em WebP para a Home e para a página /noticias.',
  },
  {
    id: 'equipe',
    label: 'Equipe',
    tag: 'Fase 2',
    title: 'Equipe do Coletivo',
    description:
      'Gerencie os integrantes dos núcleos Diretor, Gestor e Operacional exibidos no carrossel da página Nosso Propósito.',
  },
  {
    id: 'parceiros',
    label: 'Apoiadores e Parceiros',
    tag: 'Fase 2',
    title: 'Apoiadores e Parceiros',
    description:
      'Atualize as marcas, logos e ordem de exibição da faixa de Apoiadores e Parceiros na página inicial.',
  },
  {
    id: 'impacto',
    label: 'Impacto e Prêmios',
    tag: 'Fase 2',
    title: 'Impacto e Reconhecimentos',
    description:
      'Atualize indicadores de atendimento, marcos, lançamentos e certificados oficiais da página Impacto e Reconhecimentos.',
  },
  {
    id: 'transparencia',
    label: 'Transparência',
    tag: 'Fase 2',
    title: 'Portal da Transparência',
    description:
      'Publique relatórios anuais, atas, certidões e prestações de contas no Portal da Transparência.',
  },
]

function MailIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

function EyeIcon({ open }) {
  if (open) {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
        <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
        <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
        <path d="m2 2 20 20" />
      </svg>
    )
  }

  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function ArrowUpRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 7h10v10" />
      <path d="M7 17 17 7" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  )
}

function MenuIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" x2="20" y1="12" y2="12" />
      <line x1="4" x2="20" y1="6" y2="6" />
      <line x1="4" x2="20" y1="18" y2="18" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" x2="6" y1="6" y2="18" />
      <line x1="6" x2="18" y1="6" y2="18" />
    </svg>
  )
}

function NewspaperIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <path d="M18 14h-8" />
      <path d="M15 18h-5" />
      <path d="M10 6h8v4h-8V6Z" />
    </svg>
  )
}

function LayersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
    </svg>
  )
}

export default function App() {
  const { user, loading, signIn, signOut } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [activeSection, setActiveSection] = useState('visao-geral')
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const { error: authError } = await signIn(email.trim(), password)

      if (authError) {
        if (authError.message === 'Usuário sem autorização administrativa.') {
          setError('Seu usuário não possui autorização para acessar o painel administrativo.')
        } else if (authError.message?.includes('Invalid login credentials')) {
          setError('E-mail ou senha inválidos. Verifique suas credenciais e tente novamente.')
        } else {
          setError('Não foi possível verificar sua autorização. Tente novamente.')
        }
      }
    } catch {
      setError('Ocorreu um erro inesperado. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="cmn-loading" role="status" aria-live="polite">
        <img
          src={logoPreta}
          alt="Coletivo Mulheres Negras da Periferia"
          className="cmn-loading__logo"
        />
        <div className="cmn-loading__spinner" aria-hidden="true" />
        <p className="cmn-loading__text">Carregando painel editorial...</p>
      </div>
    )
  }

  if (user) {
    const current = NAV_SECTIONS.find((s) => s.id === activeSection) ?? NAV_SECTIONS[0]
    const initial = (user.email?.[0] || 'A').toUpperCase()

    return (
      <div className="cmn-dash">
        {menuOpen && (
          <div
            className="cmn-dash__backdrop"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={`cmn-dash__sidebar${menuOpen ? ' cmn-dash__sidebar--open' : ''}`}
          aria-label="Navegação do painel administrativo"
        >
          <div className="cmn-dash__sidebar-top">
            <div className="cmn-dash__sidebar-brand-row">
              <img
                src={logoBranca}
                alt="Coletivo Mulheres Negras da Periferia"
                className="cmn-dash__logo"
              />
              <button
                type="button"
                className="cmn-dash__sidebar-close"
                onClick={() => setMenuOpen(false)}
                aria-label="Fechar menu lateral"
              >
                <CloseIcon />
              </button>
            </div>
            <span className="cmn-dash__env-badge">Casa das Pretas • Admin</span>
          </div>

          <nav className="cmn-dash__nav">
            <span className="cmn-dash__nav-group-label">Conteúdo do Site</span>
            {NAV_SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`cmn-dash__nav-btn${activeSection === item.id ? ' cmn-dash__nav-btn--active' : ''
                  }`}
                onClick={() => {
                  setActiveSection(item.id)
                  setMenuOpen(false)
                }}
              >
                <span className="cmn-dash__nav-left">{item.label}</span>
                {item.tag && (
                  <span
                    className={`cmn-dash__nav-tag${item.isNext ? ' cmn-dash__nav-tag--next' : ''
                      }`}
                  >
                    {item.tag}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="cmn-dash__sidebar-footer">
            <div className="cmn-dash__user">
              <span className="cmn-dash__avatar" aria-hidden="true">
                {initial}
              </span>
              <div className="cmn-dash__user-info">
                <span className="cmn-dash__user-role">Administradora</span>
                <span className="cmn-dash__user-email" title={user.email}>
                  {user.email}
                </span>
              </div>
            </div>

            <button type="button" className="cmn-dash__logout" onClick={signOut}>
              <LogoutIcon />
              <span>Sair do painel</span>
            </button>
          </div>
        </aside>

        <div className="cmn-dash__content-wrap">
          <header className="cmn-dash__topbar">
            <div className="cmn-dash__topbar-left">
              <button
                type="button"
                className="cmn-dash__mobile-menu-btn"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Abrir menu lateral"
                aria-expanded={menuOpen}
              >
                <MenuIcon />
              </button>
              <span className="cmn-dash__topbar-title">{current.label}</span>
            </div>

            <span className="cmn-dash__status-pill">
              <span className="cmn-dash__status-dot" aria-hidden="true" />
              Conectado ao Supabase
            </span>
          </header>

          <main className="cmn-dash__main">
            {activeSection === 'visao-geral' ? (
              <>
                <section className="cmn-dash__hero">
                  <span className="cmn-dash__hero-eyebrow">
                    〰 ÁREA EDITORIAL • CASA DAS PRETAS
                  </span>
                  <h1 className="cmn-dash__hero-title">
                    Bem-vinda ao painel administrativo.
                  </h1>
                  <p className="cmn-dash__hero-desc">
                    Você está autenticada como <strong>{user.email}</strong>. A partir daqui,
                    a equipe gerencia as publicações, fotografias e atualizações do site oficial
                    com segurança e autonomia.
                  </p>
                </section>

                <section className="cmn-dash__grid" aria-label="Resumo do painel">
                  <article className="cmn-dash__card">
                    <div className="cmn-dash__card-icon">
                      <NewspaperIcon />
                    </div>
                    <span className="cmn-dash__card-eyebrow">Fase 1 • Prioridade</span>
                    <h2 className="cmn-dash__card-title">Notícias com foto</h2>
                    <p className="cmn-dash__card-desc">
                      Publicação de matérias com compressão automática para WebP, rascunhos e
                      atualização imediata na Home e em /noticias.
                    </p>
                  </article>

                  <article className="cmn-dash__card">
                    <div className="cmn-dash__card-icon">
                      <ShieldIcon />
                    </div>
                    <span className="cmn-dash__card-eyebrow">Segurança ativa</span>
                    <h2 className="cmn-dash__card-title">Acesso protegido</h2>
                    <p className="cmn-dash__card-desc">
                      Autenticação via Supabase Auth, painel separado do site público e controle
                      por regras RLS no banco de dados.
                    </p>
                  </article>

                  <article className="cmn-dash__card">
                    <div className="cmn-dash__card-icon">
                      <LayersIcon />
                    </div>
                    <span className="cmn-dash__card-eyebrow">Expansão gradual</span>
                    <h2 className="cmn-dash__card-title">Próximos módulos</h2>
                    <p className="cmn-dash__card-desc">
                      Equipe, Apoiadores e Parceiros, Impacto e Reconhecimentos e documentos do
                      Portal da Transparência entram na Fase 2.
                    </p>
                  </article>
                </section>
              </>
            ) : activeSection === 'noticias' ? (
              <NewsManager />
            ) : activeSection === 'equipe' ? (
              <TeamManager />
            ) : activeSection === 'parceiros' ? (
              <PartnersManager />
            ) : activeSection === 'impacto' ? (
              <ImpactManager />
            ) : (
              <section className="cmn-dash__module-box">
                <span className="cmn-dash__module-pill">
                  {current.tag || 'Módulo editorial'}
                </span>
                <h1 className="cmn-dash__module-title">{current.title}</h1>
                <p className="cmn-dash__module-desc">{current.description}</p>
              </section>
            )}
          </main>
        </div>
      </div>
    )
  }

  return (
    <main className="cmn-login">
      <section className="cmn-login__shell" aria-label="Formulário de acesso administrativo">
        <div className="cmn-login__brand">
          <img
            src={logoPreta}
            alt="Coletivo Mulheres Negras da Periferia"
            className="cmn-login__logo"
          />
          <span className="cmn-login__badge">
            <span className="cmn-login__badge-dot" aria-hidden="true" />
            Painel Editorial • Casa das Pretas
          </span>
        </div>

        <div className="cmn-login__card">
          <div className="cmn-login__card-accent" aria-hidden="true" />

          <header className="cmn-login__heading">
            <span className="cmn-login__eyebrow">
              <span aria-hidden="true">〰</span>
              <span>ACESSO RESTRITO</span>
            </span>
            <h1 className="cmn-login__title">Entrar no painel</h1>
            <p className="cmn-login__desc">
              Use suas credenciais autorizadas para gerenciar o site oficial.
            </p>
          </header>

          <form onSubmit={handleLogin} className="cmn-login__form">
            <div className="cmn-field">
              <label htmlFor="admin-email" className="cmn-field__label">
                E-mail
              </label>
              <div className="cmn-field__control">
                <span className="cmn-field__icon">
                  <MailIcon />
                </span>
                <input
                  id="admin-email"
                  className="cmn-field__input"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@coletivo.org.br"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className="cmn-field">
              <label htmlFor="admin-password" className="cmn-field__label">
                Senha
              </label>
              <div className="cmn-field__control">
                <span className="cmn-field__icon">
                  <LockIcon />
                </span>
                <input
                  id="admin-password"
                  className="cmn-field__input cmn-field__input--password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="cmn-field__toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </div>

            {error && (
              <div className="cmn-login__error" role="alert">
                <AlertIcon />
                <span>{error}</span>
              </div>
            )}

            <button
              className="cmn-btn-primary"
              type="submit"
              disabled={submitting}
            >
              <span className="cmn-btn-primary__label">
                {submitting ? 'Entrando...' : 'Entrar no painel'}
              </span>
              <span className="cmn-btn-primary__badge" aria-hidden="true">
                <ArrowUpRightIcon />
              </span>
            </button>
          </form>

          <footer className="cmn-login__footer">
            <ShieldIcon />
            <span>Acesso exclusivo à equipe administrativa autorizada.</span>
          </footer>
        </div>

        <p className="cmn-login__meta">
          <span className="cmn-login__diamond" aria-hidden="true" />
          <span>Coroadinho • São Luís - MA</span>
        </p>
      </section>
    </main>
  )
}
