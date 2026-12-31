import { Plus, Sprout, Trash2 } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Badge } from './Badge'
import { Button } from './Button'
import { Card } from './Card'
import { Checkbox } from './Checkbox'
import { Dialog } from './Dialog'
import { EmptyState } from './EmptyState'
import { Field, Input, Select } from './Field'
import { ProgressBar } from './ProgressBar'
import { TabPanel, Tabs } from './Tabs'
import { useToast } from './useToast'

/** As nove cores da identidade; os tons de apoio ficam em src/index.css. */
const COLORS = [
  ['Porcelain', 'bg-porcelain'],
  ['Lavender Mist', 'bg-lavender-mist'],
  ['Soft Lilac', 'bg-soft-lilac'],
  ['Orchid', 'bg-orchid'],
  ['Plum', 'bg-plum'],
  ['Deep Aubergine', 'bg-deep-aubergine'],
  ['Rose Dust', 'bg-rose-dust'],
  ['Sage', 'bg-sage'],
  ['Butter', 'bg-butter'],
] as const

const TABS = [
  { id: 'dia', label: 'Dia' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
] as const

function Section({ title, use, children }: { title: string; use: string; children: ReactNode }) {
  const id = useId()
  return (
    <Card as="section" aria-labelledby={id} className="flex flex-col gap-4">
      <div>
        <h2 id={id} className="font-display text-base font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted">{use}</p>
      </div>
      {children}
    </Card>
  )
}

/** Catálogo dos componentes base, para quem desenvolve. Fora do menu; o endereço é /ui. */
export function ComponentsPage() {
  const id = useId()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('dia')

  return (
    <section aria-labelledby={`${id}-titulo`} className="flex flex-col gap-5">
      <div>
        <h1 id={`${id}-titulo`} className="font-display text-2xl font-semibold md:text-3xl">
          Componentes
        </h1>
        <p className="mt-1 text-muted">
          As peças que formam as telas do LUNÉ, com dados de exemplo.
        </p>
      </div>

      <Section title="Cores" use="Os nomes são os mesmos nas classes: bg-plum, text-orchid.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLORS.map(([name, color]) => (
            <li key={name} className="text-sm">
              <span className={`block h-12 rounded-tile border border-line ${color}`} />
              <span className="mt-1 block">{name}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Fontes" use="Cada uma tem o seu papel.">
        <p className="font-logo text-3xl font-semibold">Cormorant Garamond: a marca</p>
        <p className="font-display text-xl font-semibold">DM Sans: os títulos</p>
        <p>Inter: todo o resto do texto</p>
      </Section>

      <Section title="Button" use="Um principal por tela. Excluir sempre pede confirmação.">
        <div className="flex flex-wrap gap-2">
          <Button>
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Principal
          </Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="quiet">Cancelar</Button>
          <Button variant="danger">
            <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
            Excluir
          </Button>
          <Button disabled>Salvando…</Button>
        </div>
      </Section>

      <Section title="Input e Select" use="Sempre dentro de um Field, que traz o rótulo e o erro.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-nome`} label="Nome">
            <Input id={`${id}-nome`} defaultValue="Beber água" />
          </Field>
          <Field id={`${id}-repete`} label="Repete" optional>
            <Select id={`${id}-repete`}>
              <option>Todo dia</option>
              <option>Toda semana</option>
            </Select>
          </Field>
          <Field
            id={`${id}-valor`}
            label="Valor (R$)"
            error="Use um valor como 500,00, ou deixe em branco."
          >
            <Input
              id={`${id}-valor`}
              defaultValue="abc"
              aria-invalid
              aria-describedby={`${id}-valor-error`}
            />
          </Field>
        </div>
      </Section>

      <Section title="Checkbox" use="O rótulo inteiro é clicável.">
        <div className="flex flex-wrap gap-x-6">
          <label className="flex min-h-11 items-center gap-3">
            <Checkbox defaultChecked />
            Lembrar um dia antes
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <Checkbox size="md" />
            Tamanho maior
          </label>
        </div>
      </Section>

      <Section title="Badge" use="A cor reforça; o texto diz tudo sozinho.">
        <div className="flex flex-wrap gap-2">
          <Badge>Faltam 12 dias</Badge>
          <Badge tone="sage">Paga</Badge>
          <Badge tone="butter">Em aberto</Badge>
          <Badge tone="rose">Hoje</Badge>
          <Badge tone="neutral">Feito</Badge>
        </div>
      </Section>

      <Section
        title="Tabs"
        use="Trocam o conteúdo da mesma tela. Funcionam com as setas do teclado."
      >
        <Tabs
          id="exemplo"
          label="Período"
          tabs={TABS}
          active={tab}
          onSelect={setTab}
          className="w-fit"
        />
        <TabPanel id="exemplo" active={tab} className="text-sm text-muted">
          Conteúdo de {TABS.find((t) => t.id === tab)!.label.toLowerCase()}.
        </TabPanel>
      </Section>

      <Section title="ProgressBar" use="Sempre com o texto do que já foi feito.">
        <ProgressBar label="6 de 10 tópicos" progress={{ done: 6, total: 10, percent: 60 }} />
        <ProgressBar
          size="sm"
          label="1 de 4 leituras"
          progress={{ done: 1, total: 4, percent: 25 }}
        />
      </Section>

      <Section title="Dialog e Toast" use="A janela pede algo; o aviso só confirma e some.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Abrir janela
          </Button>
          <Button variant="secondary" onClick={() => toast.show('Boa! Marcado como feito.')}>
            Mostrar aviso
          </Button>
        </div>
      </Section>

      <Section
        title="Card e EmptyState"
        use="O cartão agrupa; a tela vazia mostra por onde começar."
      >
        <EmptyState
          icon={Sprout}
          title="Nenhum hábito por aqui ainda."
          action={<Button>Criar o primeiro hábito</Button>}
        >
          Beber água, ler 10 páginas, alongar… comece com um só.
        </EmptyState>
      </Section>

      {open && (
        <Dialog title="Janela de exemplo" onClose={() => setOpen(false)}>
          <p>No celular ela sobe de baixo; no computador fica no centro.</p>
          <div className="mt-4 flex justify-end">
            <Button onClick={() => setOpen(false)}>Entendi</Button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
