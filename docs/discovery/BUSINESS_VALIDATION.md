# Validação de negócio — RotinaFácil

> Departamento: `business-product` · Criado em 2026-12-20
> Natureza: produto de uso pessoal, gratuito e sem monetização. A "validação" aqui é de utilidade pessoal, não de mercado.

## Hipóteses críticas
| ID | Hipótese | Como validar | Critério de sucesso | Resultado | Evidência |
|---|---|---|---|---|---|
| H1 | O problema (encaixar rotina nos horários livres) é real e recorrente para a pessoa | Uso real pelo próprio autor | Uso contínuo (ver H5) | Não testado | — |
| H2 | Descrever a rotina em texto gera uma agenda correta o bastante, com poucos ajustes | Protótipo com frases reais da pessoa | A pessoa monta a semana em poucos minutos, agenda aceita com no máximo 3 ajustes (D-09, confirmado pela pessoa) | Não testado | — |
| H3 | Um interpretador local por regras entende frases suficientes em português | Conjunto de frases de teste da própria pessoa | Ao menos 80% das frases da rotina da própria pessoa entendidas sem correção (D-09, confirmado) | Não testado | — |
| H4 | A voz via Web Speech API é útil no celular da pessoa | Testar no navegador e aparelho dela | Funciona no aparelho dela; digitação cobre os demais casos | Não testado | MDN: disponibilidade limitada e possível reconhecimento em servidor (2026-12-20) |
| H5 | A pessoa continua usando o app | Autorrelato ou contador local, sem telemetria | **Uso pessoal contínuo**; limiar: montar/ajustar a semana em 3 de 4 semanas seguidas (D-08, confirmado; persona única = a própria pessoa) | Não testado | — |
| H6 | Há alguma diferença útil frente ao Google Agenda que a pessoa já tenha | Comparar uso por 2 semanas | A pessoa prefere o app para planejar | Não testado | — |

## Unit economics (estimativa)
| Item | Valor | Premissa | Fonte |
|---|---|---|---|
| Receita | R$ 0 | Sem monetização (D-02) | Decisão da pessoa |
| Custo de IA | R$ 0 | Requisito da pessoa: IA local, leve, offline, grátis. Solução proposta pela Factory (a confirmar na arquitetura): interpretador por regras, sem API paga nem chave (D-04) | Requisito: pessoa; solução: Factory |
| Custo de armazenamento/backend | R$ 0 | Dados só no navegador (D-05) | Decisão da pessoa |
| Custo de hospedagem | Desconhecido, meta R$ 0 | Hospedagem ainda não definida (D-07); só opção sem custo, qualquer conta exige "sim" | Pendente |
| Custo de lojas de apps | R$ 0 | Sem app nativo (D-01) | Decisão da pessoa |
| CAC, LTV, churn | Não aplicável | Não há aquisição nem receita | — |

Os custos acima são metas e decisões, não medições.

## Viabilidade e conclusão
**Viável com ressalvas**, no sentido técnico e de custo (custo zero depende de hospedagem sem custo, D-07 pendente); não é uma conclusão de viabilidade de mercado, que não foi avaliada. A viabilidade de negócio não é o critério; o critério é a pessoa passar a usar o app. Ressalvas:
- Ausência de entrevistas e de usuários reais: a única evidência de demanda é o relato da própria pessoa, autora e usuária, o que enviesa a leitura (risco/limitação).
- A voz pode depender de serviço do navegador e não ser offline; a promessa "offline" vale integralmente só para texto.
- O interpretador por regras pode não cobrir a variedade de frases.
- Dados só no navegador podem ser perdidos se a pessoa limpar o navegador ou trocar de aparelho; risco aceito pela pessoa (D-10), mitigado por exportar/importar arquivo, sem custo (a tratar na arquitetura).
- A hospedagem para acesso por URL não está definida (D-07).
- Se um dia houver outras pessoas usando, tudo acima de mercado precisa ser revalidado.

## O que ainda não foi validado
- Qualquer demanda além da autora (não houve entrevistas nem teste com terceiros; não foi inventada validação).
- Resultado das metas de H2, H3 e H5 (metas definidas em D-08 e D-09; falta medir).
- Diferença percebida frente ao Google Agenda.
- Funcionamento da voz no aparelho e navegador da pessoa.
- Custo e destino da hospedagem.

## Fatos verificados / Hipóteses / Desconhecido
- **Fatos verificados:** metas e risco aceito confirmados pela pessoa (D-08, D-09, D-10); custo zero de monetização é decisão da pessoa; comportamento da Web Speech API segundo MDN.
- **Hipóteses:** H1 a H6; interpretador por regras como solução de IA local.
- **Desconhecido:** demanda externa; resultados das metas; hospedagem.
