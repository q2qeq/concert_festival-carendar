// 티켓팅 연습의 보안문자 글자
export const CAP_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // 헷갈리는 I·O·Q는 뺐다
export const captchaText = () => Array.from({ length: 6 }, () => CAP_CHARS[Math.floor(Math.random() * CAP_CHARS.length)]).join('');
