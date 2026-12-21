import { describe, expect, it } from 'vitest';
import { findDays, normalize, readDays } from '../../src/interpreter';

const SEG_SEX = [0, 1, 2, 3, 4];
const ALL = [0, 1, 2, 3, 4, 5, 6];

describe('RN-30a: normalização (acentos, caixa, espaços) com mapa de posições', () => {
  it('RN-30a: tira acento, caixa e colapsa espaços', () => {
    expect(normalize('  TERÇA \t e   Sábado ').text).toBe('terca e sabado');
    expect(normalize('Ação').text).toBe('acao');
  });
  it('RN-30a: o mapa devolve a posição no texto original', () => {
    const n = normalize('  Terça  e');
    expect(n.text).toBe('terca e');
    expect(n.map[0]).toBe(2);
    expect(n.map[n.text.length - 1]).toBe(9);
  });
  it('RN-30a: texto vazio ou só de espaços fica vazio', () => {
    expect(normalize('').text).toBe('');
    expect(normalize(' \n\t ').text).toBe('');
  });
  it('RN-30a: emoji e letras compostas não quebram o mapa', () => {
    const n = normalize('a😀b');
    expect(n.text.length).toBe(n.map.length);
  });
});

describe('RN-30a e RF-03: leitura de dias da semana', () => {
  const OK: ReadonlyArray<readonly [string, readonly number[]]> = [
    ['segunda', [0]], ['terça', [1]], ['terca', [1]], ['quarta', [2]], ['quinta', [3]], ['sexta', [4]], ['sábado', [5]], ['sabado', [5]], ['domingo', [6]],
    ['seg', [0]], ['ter', [1]], ['qua', [2]], ['qui', [3]], ['sex', [4]], ['sab', [5]], ['dom', [6]],
    ['terças e quintas', [1, 3]], ['sábados', [5]], ['domingos', [6]], ['todas as terças', [1]], ['segundas, quartas e sextas', [0, 2, 4]], ['terças-feiras', [1]], ['sábados e domingos', [5, 6]],
    ['ter.', [1]], ['SEG.', [0]], ['Sáb', [5]],
    ['segunda-feira', [0]], ['terça-feira', [1]], ['quarta feira', [2]], ['sexta feira', [4]],
    ['de segunda a sexta', SEG_SEX], ['segunda a sexta', SEG_SEX], ['seg a sex', SEG_SEX], ['seg-sex', SEG_SEX], ['seg - sex', SEG_SEX],
    ['segunda até sexta', SEG_SEX], ['de terça a quinta', [1, 2, 3]], ['sábado a domingo', [5, 6]], ['segunda-feira a sexta-feira', SEG_SEX],
    ['terça e quinta', [1, 3]], ['seg, qua e sex', [0, 2, 4]], ['seg, qua, sex', [0, 2, 4]], ['seg/qua/sex', [0, 2, 4]], ['sex e seg', [0, 4]],
    ['seg, ter e qua', [0, 1, 2]], ['segunda a quarta e sexta', [0, 1, 2, 4]], ['seg e seg', [0]], ['seg, e sex', [0, 4]],
    ['todo dia', ALL], ['todos os dias', ALL], ['diariamente', ALL], ['Todo Dia', ALL],
    ['dias úteis', SEG_SEX], ['dias uteis', SEG_SEX],
    ['fins de semana', [5, 6]], ['fim de semana', [5, 6]], ['final de semana', [5, 6]], ['finais de semana', [5, 6]],
    ['toda terça', [1]], ['todo sábado', [5]], ['na quarta', [2]], ['nos fins de semana', [5, 6]], ['às terça e quinta', [1, 3]],
  ];
  it.each(OK)('RN-30a: "%s"', (text, days) => {
    expect(readDays(text)).toMatchObject({ kind: 'days', days });
  });

  const BAD: ReadonlyArray<readonly [string, string]> = [
    ['', 'empty'],
    ['   ', 'empty'],
    ['sexta a segunda', 'range-backwards'],
    ['segunda a segunda', 'range-same-day'],
    ['segundona', 'not-days'],
    ['feriado', 'not-days'],
    ['todo mês', 'not-days'],
    ['semana que vem', 'not-days'],
    ['9h', 'not-days'],
    ['segunda e', 'trailing-text'],
    ['segunda depois do almoço', 'trailing-text'],
    ['segunda a sexta 9h', 'trailing-text'],
    ['dias quaisquer', 'not-days'],
    ['seg a', 'trailing-text'],
    ['qualquer dia', 'not-days'],
  ];
  it.each(BAD)('RN-31a: "%s" é Não entendi (%s), nunca chute', (text, reason) => {
    expect(readDays(text)).toMatchObject({ kind: 'unparsed', reason });
  });

  it('RN-30a: o trecho de origem aponta para o texto original', () => {
    const text = 'Trabalho de  Segunda a Sexta, 9h';
    const r = findDays(text);
    expect(r).toHaveLength(1);
    const first = r[0];
    expect(first?.kind).toBe('days');
    expect(text.slice(first?.span[0], first?.span[1])).toBe('de  Segunda a Sexta');
  });
});

describe('RF-03 e RN-31a: achar dias dentro da frase', () => {
  it('RN-30a: acha uma expressão de dias no meio da frase', () => {
    expect(findDays('faculdade terça e quinta das 19h às 22h30')).toMatchObject([{ kind: 'days', days: [1, 3] }]);
    expect(findDays('trabalho de segunda a sexta, 9h às 18h')).toMatchObject([{ kind: 'days', days: SEG_SEX }]);
    expect(findDays('almoço todo dia ao meio-dia por 1 hora')).toMatchObject([{ kind: 'days', days: ALL }]);
    expect(findDays('inglês sábado 10h')).toMatchObject([{ kind: 'days', days: [5] }]);
    expect(findDays('plantão sexta das 22h às 6h')).toMatchObject([{ kind: 'days', days: [4] }]);
  });
  it('RN-30a: lista com vírgula antes de horário não engole o horário', () => {
    expect(findDays('seg, qua e sex, 18h')).toMatchObject([{ kind: 'days', days: [0, 2, 4] }]);
  });
  it('RN-31a: "à noite" e "a tarde" depois do dia não viram dia', () => {
    expect(findDays('terça a noite')).toMatchObject([{ kind: 'days', days: [1] }]);
  });
  it('RN-31a: o verbo "ter" sozinho não é terça; com ponto ou em lista é', () => {
    expect(findDays('preciso ter mais tempo')).toEqual([]);
    expect(findDays('ter. 10h')).toMatchObject([{ kind: 'days', days: [1] }]);
    expect(findDays('ter e qui')).toMatchObject([{ kind: 'days', days: [1, 3] }]);
    expect(findDays('ter-feira')).toMatchObject([{ kind: 'days', days: [1] }]);
  });
  it('RN-31a: intervalo para trás vira Não entendi com o trecho', () => {
    expect(findDays('plantão sexta a segunda')).toMatchObject([{ kind: 'unparsed', reason: 'range-backwards' }]);
  });
  it('RN-31a: sem dia, nada é devolvido', () => {
    expect(findDays('')).toEqual([]);
    expect(findDays('preciso ver mais a minha mãe')).toEqual([]);
    expect(findDays('lixo !!! ??? 123')).toEqual([]);
  });
  it('RN-30a: duas expressões separadas são achadas em ordem', () => {
    expect(findDays('segunda das 9h às 10h e sábado 10h')).toMatchObject([{ days: [0] }, { days: [5] }]);
  });
});

describe('RN-31a: "ter" verbo, "seg" de segundos e plural (G2, M2, D-69, D-71)', () => {
  it('RN-31a: "ter" como verbo nunca vira terça (na dúvida, nada)', () => {
    for (const text of ['quero ter a sexta livre', 'preciso ter a quarta', 'vou ter e sex', 'academia ter e qui', 'ter a sexta', 'vou ter a segunda', 'tenho que ter, qua e sex']) {
      expect(findDays(text), text).toEqual([]);
    }
  });
  it('RN-31a: "ter" seguro continua valendo', () => {
    expect(findDays('ter e qui')).toMatchObject([{ days: [1, 3] }]);
    expect(findDays('academia seg e ter')).toMatchObject([{ days: [0, 1] }]);
    expect(findDays('seg a ter')).toMatchObject([{ days: [0, 1] }]);
    expect(findDays('seg, ter e qua')).toMatchObject([{ days: [0, 1, 2] }]);
    expect(findDays('quero ter. 10h')).toMatchObject([{ days: [1] }]);
    expect(findDays('quero ter-feira')).toMatchObject([{ days: [1] }]);
    expect(findDays('quero terça livre')).toMatchObject([{ days: [1] }]);
  });
  it('RN-31a: "30 seg" é duração, não segunda; "seg" com dia continua', () => {
    expect(findDays('30 seg de pausa')).toEqual([]);
    expect(findDays('pausa de 30 seg na seg')).toMatchObject([{ days: [0] }]);
    expect(findDays('seg 30 min')).toMatchObject([{ days: [0] }]);
  });
  it('RN-31a: plural no meio da frase', () => {
    expect(findDays('academia terças e quintas às 7h')).toMatchObject([{ days: [1, 3] }]);
    expect(findDays('feira aos sábados')).toMatchObject([{ days: [5] }]);
  });
});
