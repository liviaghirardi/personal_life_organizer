# Protótipo do LUNÉ

> No seu tempo, do seu jeito.

Protótipo de alta fidelidade das telas do LUNÉ, feito antes da prototipação no Stitch (issues #8 a #16). Ele serve de referência visual para o Stitch e, depois, para os componentes em `src/ui/`.

Os textos, valores e datas são **dados de exemplo**.

## Telas

### 1. Visão geral

![Visão geral](telas/01-visao-geral.png)

<img src="telas/01-visao-geral-celular.png" alt="Visão geral no celular" width="300">

### 2. Agenda e rotina

![Agenda e rotina](telas/02-agenda-e-rotina.png)

### 3. Estudos e carreira (caderno estilo Notion)

![Estudos e carreira](telas/03-estudos-e-carreira.png)

### 4. Financeiro

![Financeiro](telas/04-financeiro.png)

### 5. Saúde e autocuidado

![Saúde e autocuidado](telas/05-saude-e-autocuidado.png)

### 6. Projetos pessoais

![Projetos pessoais](telas/06-projetos-pessoais.png)

### 7. Biblioteca

![Biblioteca](telas/07-biblioteca.png)

### 8. Metas e objetivos

![Metas e objetivos](telas/08-metas-e-objetivos.png)

### 9. Diário pessoal

![Diário pessoal](telas/09-diario-pessoal.png)

## Identidade aplicada

| Cor | Hex | Uso no protótipo |
| --- | --- | --- |
| Porcelain | `#FAF8FA` | Fundo principal |
| Lavender Mist | `#E9DDF0` | Item ativo do menu, fundos secundários |
| Soft Lilac | `#C5A9D7` | Barras e marcadores ativos |
| Orchid | `#9871AE` | Gráficos, ícones, logotipo (nunca em texto pequeno) |
| Plum | `#674B78` | Botões principais e links |
| Deep Aubergine | `#382C40` | Todo o texto |
| Rose Dust | `#E7C7CE` | Grifo no nome, detalhes, leitura e diário |
| Sage | `#CBD9CD` | Saúde e hábitos |
| Butter | `#F0E4BD` | Avisos suaves e "Ficou para hoje?" |

- **Tipografia:** Cormorant Garamond (logotipo e toques de escrita), DM Sans (títulos), Inter (texto e números em Inter Medium).
- **Contraste:** texto em Deep Aubergine (12,4:1 sobre Porcelain), texto secundário em `#6B5F75` (5,65:1). Orchid sobre Porcelain dá 3,74:1, por isso não é usado em texto pequeno; botões usam Plum com texto branco (7,36:1).
- **Para não ter cara de IA:** sem gradientes, sem emojis, sem borda lateral colorida nos cards, ícones lineares de um único estilo, lua e estrelas só no logotipo e nas conquistas, e textos no tom de voz do LUNÉ.

## Arquivos

- `telas/`: imagens de cada tela (desktop em 1440 × 960, celular em 390 × 844 com densidade 2x).
- `fonte/`: código das telas no formato do canvas de design do Claude (`.dc.html`). Eles só abrem dentro desse editor e ficam aqui como referência de estrutura, textos e estilos. O menu lateral é um componente único (`Sidebar.dc.html`), importado por todas as telas desktop.
