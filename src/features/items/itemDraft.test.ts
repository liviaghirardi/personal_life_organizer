import type { InboxEntry, Item } from '../../lib/db'
import {
  draftFromInboxEntry,
  draftFromItem,
  draftToItemFields,
  type ItemDraft,
  validateItemDraft,
} from './itemDraft'

function entry(overrides: Partial<InboxEntry> = {}): InboxEntry {
  return {
    id: 'e1',
    user_id: 'u',
    content: 'Revisar crase',
    area: null,
    rrule: null,
    remind_at: null,
    created_at: '2026-12-20T12:00:00Z',
    ...overrides,
  }
}

const base: ItemDraft = {
  kind: 'tarefa',
  title: 'Revisar crase',
  area: 'geral',
  notes: '',
  date: '',
  startTime: '',
  endTime: '',
  rrule: null,
  reminderMinutes: null,
  isPriority: false,
}

describe('draftFromInboxEntry', () => {
  it('captura simples vira tarefa sem data', () => {
    expect(draftFromInboxEntry(entry())).toEqual({ ...base })
  })

  it('primeira linha vira o nome e o resto vira anotação', () => {
    const d = draftFromInboxEntry(entry({ content: '  Comprar presentes \n- mãe\n- vó  ' }))
    expect(d.title).toBe('Comprar presentes')
    expect(d.notes).toBe('- mãe\n- vó')
  })

  it('nome longo demais é encurtado e o texto inteiro vai para a anotação', () => {
    const long = 'a'.repeat(350)
    const d = draftFromInboxEntry(entry({ content: long }))
    expect(d.title).toHaveLength(300)
    expect(d.title.endsWith('…')).toBe(true)
    expect(d.notes).toBe(long)
  })

  it('com lembrete vira lembrete no dia e na hora locais', () => {
    const at = new Date(2026, 11, 22, 19, 5)
    const d = draftFromInboxEntry(entry({ remind_at: at.toISOString(), area: 'estudos' }))
    expect(d).toMatchObject({
      kind: 'lembrete',
      date: '2026-12-22',
      startTime: '19:05',
      area: 'estudos',
    })
  })

  it('com repetição e sem lembrete começa hoje', () => {
    const d = draftFromInboxEntry(entry({ rrule: 'FREQ=DAILY' }), new Date(2026, 11, 20, 10))
    expect(d).toMatchObject({ date: '2026-12-20', rrule: 'FREQ=DAILY' })
  })
})

describe('validateItemDraft', () => {
  it('tarefa só precisa de nome', () => {
    expect(validateItemDraft(base)).toEqual({})
    expect(validateItemDraft({ ...base, title: '  ' })).toEqual({
      title: 'Dê um nome para o item.',
    })
  })

  it('evento precisa de dia', () => {
    expect(validateItemDraft({ ...base, kind: 'evento' })).toEqual({
      date: 'Escolha o dia do evento.',
    })
  })

  it('lembrete precisa de dia e hora', () => {
    expect(validateItemDraft({ ...base, kind: 'lembrete' })).toEqual({
      date: 'Escolha o dia do lembrete.',
      startTime: 'Escolha a hora do lembrete.',
    })
  })

  it('repetição e horário precisam de dia', () => {
    expect(validateItemDraft({ ...base, rrule: 'FREQ=DAILY' }).date).toBe(
      'Para repetir, escolha a data de início.',
    )
    expect(validateItemDraft({ ...base, startTime: '10:00' }).date).toBe(
      'Escolha o dia para usar um horário.',
    )
  })

  it('fim depois do início, e fim pede início', () => {
    const day = { ...base, date: '2026-12-22' }
    expect(validateItemDraft({ ...day, startTime: '10:00', endTime: '09:00' }).endTime).toBe(
      'O fim precisa ser depois do início.',
    )
    expect(validateItemDraft({ ...day, endTime: '09:00' }).startTime).toBe(
      'Escolha o horário de início.',
    )
    expect(validateItemDraft({ ...day, startTime: '10:00', endTime: '11:00' })).toEqual({})
  })
})

describe('validação de lembrete e hábito', () => {
  it('pede o dia para lembrar', () => {
    expect(validateItemDraft({ ...base, reminderMinutes: 30 })).toEqual({
      reminder: 'Para lembrar, escolha o dia.',
    })
  })

  it('pede repetição para um hábito', () => {
    expect(validateItemDraft({ ...base, kind: 'habito', date: '2026-12-20' }).date).toBe(
      'Um hábito precisa de repetição.',
    )
  })
})

describe('draftFromItem e draftToItemFields', () => {
  const saved: Item = {
    id: 'i1',
    user_id: 'u',
    kind: 'evento',
    area: 'saude',
    title: 'Consulta',
    notes: 'Levar exames',
    date: '2026-12-28',
    start_time: '14:30:00',
    end_time: '15:30:00',
    rrule: null,
    reminder_minutes: 60,
    extra_reminder_minutes: null,
    is_priority: true,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  }

  it('leva o item salvo para o formulário', () => {
    expect(draftFromItem(saved)).toEqual({
      kind: 'evento',
      title: 'Consulta',
      area: 'saude',
      notes: 'Levar exames',
      date: '2026-12-28',
      startTime: '14:30',
      endTime: '15:30',
      rrule: null,
      reminderMinutes: 60,
      isPriority: true,
    })
  })

  it('volta para as colunas do banco, limpando vazios', () => {
    expect(
      draftToItemFields({ ...draftFromItem(saved), notes: '  ', title: ' Consulta ' }),
    ).toEqual({
      kind: 'evento',
      title: 'Consulta',
      area: 'saude',
      notes: null,
      date: '2026-12-28',
      start_time: '14:30',
      end_time: '15:30',
      rrule: null,
      reminder_minutes: 60,
      is_priority: true,
    })
  })

  it('sem dia, não guarda repetição nem lembrete', () => {
    const fields = draftToItemFields({ ...base, rrule: 'FREQ=DAILY', reminderMinutes: 0 })
    expect(fields).toMatchObject({
      date: null,
      rrule: null,
      reminder_minutes: null,
      extra_reminder_minutes: null,
    })
  })

  it('com lembrete, mantém os lembretes adicionais (não manda a coluna)', () => {
    const fields = draftToItemFields(draftFromItem({ ...saved, extra_reminder_minutes: [1440] }))
    expect(fields).not.toHaveProperty('extra_reminder_minutes')
  })

  it('"Sem lembrete" tira também os adicionais', () => {
    const fields = draftToItemFields({ ...draftFromItem(saved), reminderMinutes: null })
    expect(fields).toMatchObject({ reminder_minutes: null, extra_reminder_minutes: null })
  })
})
