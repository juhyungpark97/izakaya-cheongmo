import { readFileSync } from 'node:fs';

export function loadQuestions(file = new URL('../questions.json', import.meta.url)) {
  const items = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(items) || !items.length) throw Error('질문을 한 개 이상 입력해 주세요.');
  items.forEach((item, i) => {
    for (const field of ['seconds', 'revealSeconds']) {
      const duration = item?.[field];
      if (duration !== undefined && (!Number.isInteger(duration) || duration < 1 || duration > 300)) {
        throw Error((i + 1) + '번 ' + field + '는 1~300 사이의 정수여야 합니다.');
      }
    }
    const valid = [item?.title, item?.detail].every(s => typeof s === 'string' && s.trim());
    if (!valid || !['O', 'X'].includes(item.answer)) {
      throw Error((i + 1) + '번 질문의 title, answer(O/X), detail을 확인해 주세요.');
    }
  });
  return items;
}
