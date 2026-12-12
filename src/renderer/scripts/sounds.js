/*
 * Motor de sons ASMR sintetizados em tempo real via Web Audio API.
 * Nenhum arquivo de áudio externo é usado: todos os sons são gerados
 * proceduralmente (ruído filtrado + osciladores), o que evita qualquer
 * questão de direitos autorais e mantém o app 100% offline.
 */
(function () {
  const PROFILES = {
    velvet: { noiseType: 'lowpass', cutoff: 1200, q: 0.5, decay: 0.045, tone: null, gain: 0.5 },
    click: { noiseType: 'highpass', cutoff: 2200, q: 0.8, decay: 0.03, tone: { freq: 2800, decay: 0.02 }, gain: 0.7 },
    soft: { noiseType: 'lowpass', cutoff: 700, q: 0.3, decay: 0.05, tone: null, gain: 0.3 },
    typewriter: { noiseType: 'bandpass', cutoff: 1600, q: 2.2, decay: 0.06, tone: { freq: 1100, decay: 0.035 }, gain: 0.8 },
  };

  class TypingSoundEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.profile = 'velvet';
      this.enabled = true;
      this.volume = 0.5;
      this.lastPlay = 0;
      this.minInterval = 14; // ms, evita excesso de vozes simultâneas em digitação muito rápida
      this.customBuffer = null; // único slot de áudio de digitação personalizado
    }

    setProfile(profile) {
      if (PROFILES[profile] || profile === 'none' || profile === 'custom') {
        this.profile = profile;
      }
    }

    // Carrega e decodifica o áudio de digitação personalizado (escolhido pelo
    // usuário em "Adicionar áudio"), para tocar via Web Audio com o mesmo
    // controle de volume dos perfis sintetizados. Substitui o anterior.
    async loadCustomSound(url) {
      this.ensureContext();
      try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        this.customBuffer = await this.ctx.decodeAudioData(arrayBuffer);
      } catch (err) {
        console.error('Falha ao carregar som personalizado:', url, err);
        this.customBuffer = null;
      }
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
    }

    setVolume(volume) {
      this.volume = Math.max(0, Math.min(1, Number(volume)));
    }

    ensureContext() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.buildNoiseBuffer();
    }

    buildNoiseBuffer() {
      const duration = 0.12;
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(duration * sampleRate);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    trigger() {
      if (!this.enabled || this.profile === 'none') return;

      const now = performance.now();
      if (now - this.lastPlay < this.minInterval) return;
      this.lastPlay = now;

      this.ensureContext();
      if (this.ctx.state === 'suspended') this.ctx.resume();

      if (this.profile === 'custom') {
        this.playCustom();
        return;
      }

      const spec = PROFILES[this.profile];
      if (!spec) return;

      const t0 = this.ctx.currentTime;
      const jitter = 0.9 + Math.random() * 0.2;

      // Camada de ruído filtrado (corpo do "clique")
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = spec.noiseType;
      filter.frequency.value = spec.cutoff * jitter;
      filter.Q.value = spec.q;

      const gainNode = this.ctx.createGain();
      const peak = spec.gain * this.volume;
      gainNode.gain.setValueAtTime(0.0001, t0);
      gainNode.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0005), t0 + 0.004);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.decay);

      source.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      source.start(t0);
      source.stop(t0 + spec.decay + 0.02);

      // Camada tonal opcional (dá "corpo" ao clique: tecla mecânica / máquina de escrever)
      if (spec.tone) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = spec.tone.freq * jitter;

        const toneGain = this.ctx.createGain();
        const tonePeak = peak * 0.35;
        toneGain.gain.setValueAtTime(0.0001, t0);
        toneGain.gain.exponentialRampToValueAtTime(Math.max(tonePeak, 0.0003), t0 + 0.003);
        toneGain.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.tone.decay);

        osc.connect(toneGain);
        toneGain.connect(this.ctx.destination);

        osc.start(t0);
        osc.stop(t0 + spec.tone.decay + 0.02);
      }
    }

    playCustom() {
      if (!this.customBuffer) return;

      const source = this.ctx.createBufferSource();
      source.buffer = this.customBuffer;

      const gainNode = this.ctx.createGain();
      gainNode.gain.value = this.volume;

      source.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      source.start();
    }
  }

  window.typingSoundEngine = new TypingSoundEngine();
})();
