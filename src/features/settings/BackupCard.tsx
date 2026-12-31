import { Download } from 'lucide-react'
import { useId, useState } from 'react'
import { todayISO } from '../../lib/dates'
import { downloadFile } from '../../lib/download'
import { useOnline } from '../../lib/offline/connection'
import { zip } from '../../lib/zip'
import { Button } from '../../ui/Button'
import { Field, Select } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import { PinGate } from '../pin/PinGate'
import { moduleFiles, type ModuleId, MODULES, toJson } from './backup'
import { fetchEverything, fetchModule } from './backupApi'

const TITLE = 'Cópia dos seus dados'

/** Baixar tudo em JSON ou um módulo em planilhas. Traz dados das seções com PIN, então pede o PIN. */
export function BackupCard() {
  return (
    <PinGate title={TITLE} level={2}>
      <Backup />
    </PinGate>
  )
}

function Backup() {
  const id = useId()
  const online = useOnline()
  const toast = useToast()
  const [module, setModule] = useState<ModuleId>('agenda')
  const [busy, setBusy] = useState<'json' | 'csv' | null>(null)
  const [failed, setFailed] = useState(false)

  async function run(kind: 'json' | 'csv') {
    setBusy(kind)
    setFailed(false)
    try {
      if (kind === 'json') {
        const json = toJson(await fetchEverything())
        downloadFile(`lune-backup-${todayISO()}.json`, json, 'application/json')
        toast.show('Cópia completa baixada.')
      } else {
        const files = moduleFiles(module, await fetchModule(module))
        if (files.length === 0) {
          toast.show('Ainda não há nada para baixar aqui.')
          return
        }
        downloadFile(`lune-${module}-${todayISO()}.zip`, zip(files), 'application/zip')
        toast.show('Planilhas baixadas.')
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-card border border-line bg-surface p-5"
    >
      <h2 id={`${id}-title`} className="font-display text-base font-semibold">
        {TITLE}
      </h2>
      <p className="mt-1 text-sm text-muted">
        Os arquivos trazem tudo o que você registrou, inclusive finanças e saúde, e não têm senha.
        Guarde em um lugar seguro. Fotos, materiais e certificados enviados não entram.
      </p>
      <Button
        onClick={() => void run('json')}
        disabled={!online || busy !== null}
        size="lg"
        className="mt-4"
      >
        <Download size={16} strokeWidth={1.8} aria-hidden="true" />
        {busy === 'json' ? 'Preparando…' : 'Baixar tudo (JSON)'}
      </Button>

      <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line-soft pt-4">
        <div className="min-w-56 flex-1">
          <Field id={`${id}-module`} label="Planilhas (CSV) de">
            <Select
              id={`${id}-module`}
              value={module}
              onChange={(e) => setModule(e.target.value as ModuleId)}
            >
              {MODULES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button
          onClick={() => void run('csv')}
          disabled={!online || busy !== null}
          variant="secondary"
          className="text-plum"
        >
          {busy === 'csv' ? 'Preparando…' : 'Baixar planilhas'}
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted">
        Vêm em um arquivo .zip e abrem no Excel ou no Google Planilhas.
      </p>
      {!online && <p className="mt-2 text-sm text-muted">Conecte-se à internet para baixar.</p>}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-plum">
          Não deu para preparar o arquivo agora. Confira sua conexão e tente de novo.
        </p>
      )}
    </section>
  )
}
