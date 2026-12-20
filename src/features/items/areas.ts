import type { ItemArea } from '../../lib/db'

/** Nome de cada área como aparece para a pessoa. */
export const AREA_LABELS: Record<ItemArea, string> = {
  geral: 'Geral',
  agenda: 'Agenda',
  estudos: 'Estudos',
  financeiro: 'Financeiro',
  saude: 'Saúde',
  projetos: 'Projetos',
  biblioteca: 'Biblioteca',
  metas: 'Metas',
  diario: 'Diário',
}

export const AREAS = Object.keys(AREA_LABELS) as ItemArea[]

/** Tela de cada área (itens gerais ficam na agenda). */
export const AREA_PATHS: Record<ItemArea, string> = {
  geral: '/agenda',
  agenda: '/agenda',
  estudos: '/estudos',
  financeiro: '/financeiro',
  saude: '/saude',
  projetos: '/projetos',
  biblioteca: '/biblioteca',
  metas: '/metas',
  diario: '/diario',
}
