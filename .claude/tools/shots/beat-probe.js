// 대표곡의 빠르기(bpm)와 첫 박 위치(beatAt)를 유튜브 재생 소리에서 잰다(2026-12-28).
// 파일을 내려받지 않는다. 브라우저에서 영상 페이지(youtube.com/watch?v=…)를 열고, 이 코드를 페이지에서 실행한다.
//   1) START 부분을 실행한다(소리는 꺼지고 영상이 처음부터 재생된다). 광고가 나오면 끝난 뒤에 실행한다.
//   2) 90초쯤 지나 MEASURE 부분을 실행하면 { bpm, beatAt, … }이 나온다.
// 결과 읽는 법: bpm이 체감 박의 두 배로 나오면(예: 158) 절반(79)을 넣는다. beatAt은 나온 값에서 0.02초쯤 뺀다(소리 처리 지연).
//   절반으로 넣을 때 짝·홀 어느 쪽이 첫 박인지는 lowEvenOdd에서 큰 쪽(저음이 센 쪽): 앞이 크면 beatAt 그대로, 뒤가 크면 beatAt + 60/bpm.

/* START */
{
  const v = document.querySelector('video');
  const ctx = new AudioContext();
  const src = ctx.createMediaElementSource(v);
  const sp = ctx.createScriptProcessor(1024, 2, 1);
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(sp); sp.connect(g); g.connect(ctx.destination);
  window.__rec = []; let lp = 0; const a = Math.exp(-2 * Math.PI * 150 / ctx.sampleRate);
  sp.onaudioprocess = (e) => {
    const L = e.inputBuffer.getChannelData(0), R = e.inputBuffer.getChannelData(1), t = v.currentTime, half = L.length / 2;
    for (let h = 0; h < 2; h++) {
      let lo = 0, all = 0;
      for (let i = h * half; i < (h + 1) * half; i++) { const x = (L[i] + R[i]) / 2; lp = a * lp + (1 - a) * x; lo += lp * lp; all += x * x; }
      window.__rec.push([t + (h * half) / ctx.sampleRate, lo / half, all / half, ctx.currentTime]);
    }
  };
  v.currentTime = 0; v.play(); ctx.resume();
}

/* MEASURE (from·to: 찾을 빠르기 범위) */
{
  const from = 60, to = 180;
  const rec = window.__rec, N = rec.length, dt = 512 / 48000;
  const offs = rec.filter((_, i) => i % 2 === 0).map((r) => r[0] - r[3]).sort((a, b) => a - b);
  const off = offs[Math.floor(offs.length / 2)];
  const timeOf = (i) => rec[i - (i % 2)][3] + (i % 2) * dt + off;
  const o = new Float32Array(N);
  for (let i = 1; i < N; i++) { const d = Math.log(1e-7 + rec[i][2]) - Math.log(1e-7 + rec[i - 1][2]); o[i] = d > 0 ? d : 0; }
  let best = null;
  for (let bpm = from; bpm <= to; bpm += 0.01) {
    const per = 60 / bpm; let re = 0, im = 0;
    for (let i = 0; i < N; i++) { const ph = 2 * Math.PI * timeOf(i) / per; re += o[i] * Math.cos(ph); im += o[i] * Math.sin(ph); }
    const mag = Math.hypot(re, im);
    if (!best || mag > best.mag) best = { bpm: +bpm.toFixed(2), mag, beatAt: +((((Math.atan2(im, re) / (2 * Math.PI)) * per) % per + per) % per).toFixed(3) };
  }
  const per = 60 / best.bpm, lowEvenOdd = [0, 0];
  for (let i = 0; i < N; i++) { const t = timeOf(i), k = Math.round((t - best.beatAt) / per); if (k >= 0 && Math.abs(t - (best.beatAt + k * per)) < 0.03) lowEvenOdd[k % 2] += rec[i][1]; }
  console.log({ ...best, lowEvenOdd, seconds: +timeOf(N - 1).toFixed(1) });
}
