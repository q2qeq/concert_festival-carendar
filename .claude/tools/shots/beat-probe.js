// 대표곡의 빠르기(bpm)와 첫 박 위치(beatAt)를 유튜브 재생 소리에서 잰다(2026-12-28).
// 파일을 내려받지 않는다. 브라우저에서 영상 페이지(youtube.com/watch?v=…)를 열고, 이 파일 전체를 페이지에서 실행한 뒤
//   1) await __beat.start()      소리를 끄고 영상을 처음부터 재생하며 기록을 시작한다(광고가 끝난 뒤에 부른다. __beat.ad()가 true면 광고 중)
//   2) 60초쯤 뒤 __beat.measure(expected)   expected = 지금 데이터의 bpm. { bpm, beatAt, match, … }을 돌려준다
// measure가 하는 일: expected의 0.5배·1배·2배 둘레(±4%)에서 박이 가장 또렷한 빠르기를 찾고, 체감 박(expected 쪽)으로 돌려놓는다.
//   두 배로 재진 곡은 짝·홀 가운데 저음이 센 쪽을 첫 박으로 고른다. beatAt에서 소리 처리 지연 0.02초를 뺀다.
//   match가 false면(sharp 0.09 이하: 어느 배수에서도 박이 또렷하지 않음) 값을 넣지 않는다. 12/28에 37곡을 재서 8곡이 여기 걸렸다(발라드·랩처럼 타악이 약한 곡).
//   두 배로 재진 곡에서 lowEvenOdd 두 값이 비슷하면(1.25배 안) 첫 박이 반 박 밀렸을 수 있다. 들어 보고 어긋나면 beatAt에 30/bpm을 더한다.
window.__beat = {
  ad: () => !!document.querySelector('#movie_player.ad-showing, .ad-showing'),
  async start() {
    const v = document.querySelector('video');
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      const src = ctx.createMediaElementSource(v);
      const sp = ctx.createScriptProcessor(1024, 2, 1);
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(sp); sp.connect(g); g.connect(ctx.destination);
      let lp = 0; const a = Math.exp(-2 * Math.PI * 150 / ctx.sampleRate);
      sp.onaudioprocess = (e) => {
        const L = e.inputBuffer.getChannelData(0), R = e.inputBuffer.getChannelData(1), t = v.currentTime, half = L.length / 2;
        for (let h = 0; h < 2; h++) {
          let lo = 0, all = 0;
          for (let i = h * half; i < (h + 1) * half; i++) { const x = (L[i] + R[i]) / 2; lp = a * lp + (1 - a) * x; lo += lp * lp; all += x * x; }
          this.rec.push([t + (h * half) / ctx.sampleRate, lo / half, all / half, ctx.currentTime]);
        }
      };
    }
    v.currentTime = 0; this.rec = [];
    await v.play().catch(() => {});
    await this.ctx.resume().catch(() => {});
    this.rec = [];
    return { state: this.ctx.state, paused: v.paused, title: document.title };
  },
  measure(expected) {
    const rec = this.rec, N = rec.length, sr = this.ctx.sampleRate, dt = 512 / sr;
    if (N < 2000) return { match: false, why: 'too short', n: N };
    const offs = rec.filter((_, i) => i % 2 === 0).map((r) => r[0] - r[3]).sort((a, b) => a - b);
    const off = offs[Math.floor(offs.length / 2)];
    const timeOf = (i) => rec[i - (i % 2)][3] + (i % 2) * dt + off;
    const T = new Float64Array(N), o = new Float32Array(N);
    let total = 0;
    for (let i = 0; i < N; i++) { T[i] = timeOf(i); if (i) { const d = Math.log(1e-7 + rec[i][2]) - Math.log(1e-7 + rec[i - 1][2]); o[i] = d > 0 ? d : 0; total += o[i]; } }
    const fit = (b0, b1) => {
      let best = null;
      for (let bpm = b0; bpm <= b1; bpm += 0.01) {
        const per = 60 / bpm; let re = 0, im = 0;
        for (let i = 0; i < N; i++) { const ph = 2 * Math.PI * T[i] / per; re += o[i] * Math.cos(ph); im += o[i] * Math.sin(ph); }
        const mag = Math.hypot(re, im);
        if (!best || mag > best.mag) best = { bpm, mag, at: ((((Math.atan2(im, re) / (2 * Math.PI)) * per) % per) + per) % per };
      }
      return best;
    };
    const cands = [0.5, 1, 2].map((m) => ({ m, ...fit(expected * m * 0.96, expected * m * 1.04) }));
    const top = cands.reduce((a, b) => (b.mag > a.mag ? b : a));
    const sharp = top.mag / total; // 0~1, 박에 모인 정도
    const perM = 60 / top.bpm, low = [0, 0];
    for (let i = 0; i < N; i++) { const k = Math.round((T[i] - top.at) / perM); if (k >= 0 && Math.abs(T[i] - (top.at + k * perM)) < 0.03) low[k % 2] += rec[i][1]; }
    let bpm = top.bpm / top.m, at = top.at;
    if (top.m === 2 && low[1] > low[0]) at += perM;
    at = (((at - 0.02) % (60 / bpm)) + 60 / bpm) % (60 / bpm);
    return {
      match: sharp > 0.09, bpm: +bpm.toFixed(2), beatAt: +at.toFixed(2), measuredAt: top.m, sharp: +sharp.toFixed(3),
      lowEvenOdd: low.map((x) => +x.toFixed(2)), seconds: +(T[N - 1] - T[0]).toFixed(1), cands: cands.map((c) => [c.m, +c.bpm.toFixed(2), +(c.mag / total).toFixed(3)]),
    };
  },
};
