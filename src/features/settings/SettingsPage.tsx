import { type FormEvent, useId, useRef, useState } from 'react'
import { useAuth } from '../../lib/auth'
import type { Profile, ProfileChanges } from '../../lib/db'
import { type Theme, toTheme } from '../../lib/theme'
import { Avatar } from '../../ui/Avatar'
import { useToast } from '../../ui/useToast'
import { PinCard } from '../pin/PinCard'
import { Field, field } from '../studies/Field'
import { BackupCard } from './BackupCard'
import { InstallCard } from './InstallCard'
import { useMe, useProfile, useSavePhoto, useUpdateProfile } from './hooks'
import { PHOTO_TYPES, photoProblem } from './settings'

const card = 'rounded-card border border-line bg-surface p-5'
const cardTitle = 'font-display text-base font-semibold'
const ERROR = 'Não deu para salvar agora. Tente de novo.'

const THEME_OPTIONS: { id: Theme; label: string; detail: string }[] = [
  { id: 'claro', label: 'Claro', detail: 'O LUNÉ de sempre' },
  { id: 'escuro', label: 'Escuro', detail: 'Mais suave à noite' },
  { id: 'sistema', label: 'Automático', detail: 'Segue o aparelho' },
]

export function SettingsPage() {
  const profile = useProfile()
  return (
    <section className="flex max-w-2xl flex-col gap-5" aria-labelledby="config-titulo">
      <h1 id="config-titulo" className="font-display text-2xl font-semibold md:text-3xl">
        Configurações
      </h1>
      {profile.data ? (
        <>
          <ProfileCard profile={profile.data} />
          <ThemeCard profile={profile.data} />
          <NotificationsCard profile={profile.data} />
        </>
      ) : profile.isError ? (
        <div className={card}>
          <p>Não deu para carregar suas configurações agora.</p>
          <button
            type="button"
            onClick={() => void profile.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : (
        <p className="text-muted" role="status">
          Carregando suas configurações…
        </p>
      )}
      <PinCard />
      <BackupCard />
      <InstallCard />
    </section>
  )
}

function ProfileCard({ profile }: { profile: Profile }) {
  const id = useId()
  const { user } = useAuth()
  const me = useMe()
  const [name, setName] = useState(me.name ?? '')
  const [nameError, setNameError] = useState<string | undefined>()
  const [photoError, setPhotoError] = useState<string | null>(null)
  const update = useUpdateProfile()
  const savePhoto = useSavePhoto()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const display_name = name.trim()
    if (!display_name) {
      setNameError('Como podemos te chamar?')
      document.getElementById(`${id}-name`)?.focus()
      return
    }
    try {
      await update.mutateAsync({ display_name })
      setName(display_name)
      toast.show(`Pronto, ${display_name}.`)
    } catch {
      toast.show(ERROR)
    }
  }

  async function changePhoto(file: File | null) {
    const problem = file && photoProblem(file)
    setPhotoError(problem)
    if (problem) return
    try {
      await savePhoto.mutateAsync({ profile, file })
      toast.show(file ? 'Foto atualizada.' : 'Sua foto foi tirada.')
    } catch {
      setPhotoError('Não deu para salvar a foto agora. Tente de novo.')
    }
  }

  return (
    <section className={card} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={cardTitle}>
        Perfil
      </h2>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Avatar name={me.name} src={me.photo} size={64} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={savePhoto.isPending}
            className="min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac disabled:opacity-60"
          >
            {savePhoto.isPending ? 'Salvando…' : 'Trocar foto'}
          </button>
          {profile.avatar_path && (
            <button
              type="button"
              onClick={() => void changePhoto(null)}
              disabled={savePhoto.isPending}
              className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain disabled:opacity-60"
            >
              Tirar foto enviada
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept={PHOTO_TYPES.join(',')}
            aria-label="Enviar foto"
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void changePhoto(file)
            }}
          />
        </div>
      </div>
      {photoError && (
        <p role="alert" className="mt-2 text-sm text-plum">
          {photoError}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-4 flex flex-col gap-3">
        <Field id={`${id}-name`} label="Nome nas saudações" error={nameError}>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setNameError(undefined)
            }}
            maxLength={60}
            autoComplete="given-name"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
            className={field}
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm break-words text-muted">Conta: {user?.email}</p>
          <button
            type="submit"
            disabled={update.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            Salvar nome
          </button>
        </div>
      </form>
    </section>
  )
}

/** Salva uma preferência na hora; se falhar, ela volta ao que era. */
function usePreference() {
  const update = useUpdateProfile()
  const toast = useToast()
  return (changes: ProfileChanges) => update.mutate(changes, { onError: () => toast.show(ERROR) })
}

function ThemeCard({ profile }: { profile: Profile }) {
  const id = useId()
  const save = usePreference()
  const theme = toTheme(profile.theme)
  return (
    <fieldset className={card}>
      <legend className="sr-only">Tema</legend>
      <h2 aria-hidden="true" className={cardTitle}>
        Tema
      </h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {THEME_OPTIONS.map((t) => (
          <label
            key={t.id}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2 has-checked:border-plum has-checked:bg-lilac-wash"
          >
            <input
              type="radio"
              name={`${id}-theme`}
              checked={theme === t.id}
              onChange={() => save({ theme: t.id })}
              aria-label={t.label}
              aria-describedby={`${id}-${t.id}`}
              className="size-5 accent-plum"
            />
            <span>
              <span className="block text-sm font-medium">{t.label}</span>
              <span id={`${id}-${t.id}`} className="block text-[12.5px] text-muted">
                {t.detail}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const NOTIFICATIONS = [
  {
    key: 'notify_reminders',
    label: 'Lembretes dos itens',
    detail: 'No horário que você escolher em cada um.',
  },
  {
    key: 'notify_daily_summary',
    label: 'Resumo do dia',
    detail: 'De manhã cedo, com o que está marcado.',
  },
] as const

function NotificationsCard({ profile }: { profile: Profile }) {
  const id = useId()
  const save = usePreference()
  return (
    <section className={card} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={cardTitle}>
        Notificações
      </h2>
      <p className="mt-1 text-sm text-muted">
        O LUNÉ ainda não envia notificações. Sua escolha já fica guardada para quando elas chegarem.
      </p>
      <ul className="mt-2">
        {NOTIFICATIONS.map((n) => (
          <li key={n.key} className="border-b border-line-soft last:border-b-0">
            <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
              <input
                type="checkbox"
                checked={profile[n.key]}
                onChange={(e) => save({ [n.key]: e.target.checked })}
                aria-label={n.label}
                aria-describedby={`${id}-${n.key}`}
                className="size-5 accent-plum"
              />
              <span>
                <span className="block text-sm font-medium">{n.label}</span>
                <span id={`${id}-${n.key}`} className="block text-[12.5px] text-muted">
                  {n.detail}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}
