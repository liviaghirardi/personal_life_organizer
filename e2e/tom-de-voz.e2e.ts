import { day } from './dados.ts'
import { AxeBuilder, expect, showTheme, test } from './fixtures.ts'

const past = day(-7)

for (const [path, label] of [
  ['/estudos', `Era ${past.slice(8)}/${past.slice(5, 7)}`],
  ['/financeiro/contas', 'Em aberto'],
  ['/saude', 'Hora de marcar'],
  [`/estudos/cronograma?semana=${past}`, 'Ficou para trás'],
] as const) {
  test(`o que passou do dia aparece sem cobrança: ${path}`, async ({ page, signIn, db }, info) => {
    async function insert<T>(request: PromiseLike<{ data: T; error: unknown }>) {
      const { data, error } = await request
      expect(error).toBeNull()
      return data as NonNullable<T>
    }
    const item = (title: string, area: 'estudos' | 'financeiro', rrule: string | null = null) =>
      insert(db.from('items').insert({ title, area, date: past, rrule }).select().single())

    const course = await insert(
      db.from('courses').insert({ name: 'Banco de Dados', code: 'BD' }).select().single(),
    )
    const homework = await item('Resumo do capítulo · BD', 'estudos')
    await insert(
      db
        .from('course_deadlines')
        .insert({ course_id: course.id, item_id: homework.id, kind: 'trabalho' })
        .select(),
    )
    const bill = await item('Internet', 'financeiro', 'FREQ=MONTHLY')
    await insert(
      db
        .from('recurring_bills')
        .insert({
          item_id: bill.id,
          name: 'Internet',
          amount: 99.9,
          due_day: Number(past.slice(8)),
        })
        .select(),
    )
    const doctor = await insert(
      db.from('doctors').insert({ specialty: 'Dentista', interval_months: 6 }).select().single(),
    )
    await insert(
      db
        .from('appointments')
        .insert({ doctor_id: doctor.id, on_date: day(-300) })
        .select(),
    )
    const contest = await insert(
      db.from('contests').insert({ name: 'Prefeitura de Exemplo' }).select().single(),
    )
    const subject = await insert(
      db
        .from('contest_subjects')
        .insert({ contest_id: contest.id, name: 'Noções de Informática' })
        .select()
        .single(),
    )
    const topic = await insert(
      db
        .from('contest_topics')
        .insert({ subject_id: subject.id, title: 'Segurança da informação e cópias de segurança' })
        .select()
        .single(),
    )
    const plan = await db.rpc('plan_topic', { p_topic_id: topic.id, p_date: past })
    expect(plan.error).toBeNull()
    await signIn()

    await page.goto(path)
    const badge = page.getByText(label)
    for (const theme of ['claro', 'escuro'] as const) {
      await showTheme(page, theme)
      await expect(badge.first()).toBeVisible()
      await expect(page.getByText(/atrasad/i)).toHaveCount(0)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await badge.first().scrollIntoViewIfNeeded()
      await info.attach(`tom${path.split('?')[0]!.replaceAll('/', '-')}-${theme}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
    }
    if (path === '/financeiro/contas')
      await expect(page.getByText(/^venceu /).first()).toBeVisible()
  })
}
