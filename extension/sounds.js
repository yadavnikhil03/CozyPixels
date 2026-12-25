// Sounds made on the spot with Web Audio: nothing to download, and they never loop audibly.
let audioCtx = null;
let masterGain = null;
let analyser = null;
let currentVolume = 0.5;
const activeSounds = {}; // rain, fire, waves, brown

function initAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = currentVolume;
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function getWhiteNoiseBuffer() {
  const size = audioCtx.sampleRate * 2;
  const buffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function getPinkNoiseBuffer() {
  const size = audioCtx.sampleRate * 2;
  const buffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < size; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    data[i] = pink * 0.11; // normal scaling
  }
  return buffer;
}

function getBrownNoiseBuffer() {
  const size = audioCtx.sampleRate * 2;
  const buffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  let accum = 0.0;
  for (let i = 0; i < size; i++) {
    const white = Math.random() * 2 - 1;
    accum = (accum + (0.02 * white)) / 1.02;
    data[i] = accum * 3.5;
  }
  return buffer;
}

function startSound(type) {
  initAudio();
  if (activeSounds[type]) return;

  if (type === 'rain') {
    // Background heavy rain rumble (pink noise lowpass)
    const source1 = audioCtx.createBufferSource();
    source1.buffer = getPinkNoiseBuffer();
    source1.loop = true;
    
    const filter1 = audioCtx.createBiquadFilter();
    filter1.type = 'lowpass';
    filter1.frequency.value = 450;

    const gain1 = audioCtx.createGain();
    gain1.gain.value = 0.22;

    source1.connect(filter1);
    filter1.connect(gain1);
    gain1.connect(masterGain);
    source1.start();

    // High frequency splatter drops on foliage/surfaces (white noise bandpass)
    const source2 = audioCtx.createBufferSource();
    source2.buffer = getWhiteNoiseBuffer();
    source2.loop = true;
    
    const filter2 = audioCtx.createBiquadFilter();
    filter2.type = 'bandpass';
    filter2.frequency.value = 4500;
    filter2.Q.value = 1.0;

    const gain2 = audioCtx.createGain();
    gain2.gain.value = 0.035;

    source2.connect(filter2);
    filter2.connect(gain2);
    gain2.connect(masterGain);
    source2.start();

    // Random pitter-patter droplet peaks scheduled
    const intervalId = setInterval(() => {
      if (!audioCtx || audioCtx.state === 'suspended') return;
      if (Math.random() > 0.35) {
        const t = audioCtx.currentTime;
        const dur = 0.04 + Math.random() * 0.06;
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2000 + Math.random() * 2500, t);
        osc.frequency.exponentialRampToValueAtTime(1000 + Math.random() * 500, t + dur);
        
        const gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(0.005 + Math.random() * 0.007, t);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        
        osc.connect(gainNode);
        gainNode.connect(masterGain);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      }
    }, 150);

    activeSounds.rain = { 
      source1, 
      gain1, 
      filter1,
      source2,
      gain2,
      filter2,
      interval: intervalId,
      stop: () => {
        try { source1.stop(); } catch(e){}
        try { source1.disconnect(); } catch(e){}
        try { filter1.disconnect(); } catch(e){}
        try { gain1.disconnect(); } catch(e){}
        try { source2.stop(); } catch(e){}
        try { source2.disconnect(); } catch(e){}
        try { filter2.disconnect(); } catch(e){}
        try { gain2.disconnect(); } catch(e){}
        clearInterval(intervalId);
      }
    };
  } 
  else if (type === 'fire') {
    // 1. Deep rumble base flame
    const rumbleSource = audioCtx.createBufferSource();
    rumbleSource.buffer = getPinkNoiseBuffer();
    rumbleSource.loop = true;

    const rumbleFilter = audioCtx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 150;

    const rumbleGain = audioCtx.createGain();
    rumbleGain.gain.value = 0.35;

    rumbleSource.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    rumbleSource.start();

    // 2. Scheduled crackling pops & thumps
    const intervalId = setInterval(() => {
      if (!audioCtx || audioCtx.state === 'suspended') return;
      if (Math.random() > 0.45) {
        const t = audioCtx.currentTime;
        const dur = 0.01 + Math.random() * 0.02;
        
        // Crisp high snap click
        const crackleBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
        const data = crackleBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - (i / data.length), 4);
        }
        const popSource = audioCtx.createBufferSource();
        popSource.buffer = crackleBuffer;
        
        const popFilter = audioCtx.createBiquadFilter();
        popFilter.type = 'bandpass';
        popFilter.frequency.value = 2500 + Math.random() * 2500;
        popFilter.Q.value = 2.0;
        
        const popGain = audioCtx.createGain();
        popGain.gain.setValueAtTime(0.04 + Math.random() * 0.05, t);
        popGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        
        popSource.connect(popFilter);
        popFilter.connect(popGain);
        popGain.connect(masterGain);
        popSource.start(t);
        
        // Deep log pop thump (sub-bass pop resonance)
        if (Math.random() > 0.6) {
          const oscThump = audioCtx.createOscillator();
          oscThump.type = 'triangle';
          oscThump.frequency.setValueAtTime(80 + Math.random() * 60, t);
          oscThump.frequency.exponentialRampToValueAtTime(30, t + 0.08);
          
          const thumpGain = audioCtx.createGain();
          thumpGain.gain.setValueAtTime(0.12, t);
          thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
          
          oscThump.connect(thumpGain);
          thumpGain.connect(masterGain);
          oscThump.start(t);
          oscThump.stop(t + 0.1);
        }
      }
    }, 150);

    activeSounds.fire = {
      source: rumbleSource,
      gain: rumbleGain,
      filter: rumbleFilter,
      interval: intervalId,
      stop: () => {
        try { rumbleSource.stop(); } catch(e){}
        try { rumbleSource.disconnect(); } catch(e){}
        try { rumbleFilter.disconnect(); } catch(e){}
        try { rumbleGain.disconnect(); } catch(e){}
        clearInterval(intervalId);
      }
    };
  } 
  else if (type === 'waves') {
    // Immersive 3D stereo panning waves
    const sourceL = audioCtx.createBufferSource();
    sourceL.buffer = getPinkNoiseBuffer();
    sourceL.loop = true;
    
    const filterL = audioCtx.createBiquadFilter();
    filterL.type = 'lowpass';
    filterL.frequency.value = 350;
    
    const gainL = audioCtx.createGain();
    gainL.gain.setValueAtTime(0.02, audioCtx.currentTime);
    
    const pannerL = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
    if (pannerL) pannerL.pan.value = -0.7;

    sourceL.connect(filterL);
    filterL.connect(gainL);
    if (pannerL) {
      gainL.connect(pannerL);
      pannerL.connect(masterGain);
    } else {
      gainL.connect(masterGain);
    }
    sourceL.start();

    const sourceR = audioCtx.createBufferSource();
    sourceR.buffer = getPinkNoiseBuffer();
    sourceR.loop = true;
    
    const filterR = audioCtx.createBiquadFilter();
    filterR.type = 'lowpass';
    filterR.frequency.value = 380;
    
    const gainR = audioCtx.createGain();
    gainR.gain.setValueAtTime(0.02, audioCtx.currentTime);
    
    const pannerR = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
    if (pannerR) pannerR.pan.value = 0.7;

    sourceR.connect(filterR);
    filterR.connect(gainR);
    if (pannerR) {
      gainR.connect(pannerR);
      pannerR.connect(masterGain);
    } else {
      gainR.connect(masterGain);
    }
    sourceR.start();

    // Wave swell automation intervals (panned slightly out of phase for rolling effect)
    const waveTimerL = setInterval(() => {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      gainL.gain.linearRampToValueAtTime(0.14, t + 4.2);
      gainL.gain.linearRampToValueAtTime(0.02, t + 8.5);
    }, 8500);

    const waveTimerR = setInterval(() => {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      gainR.gain.linearRampToValueAtTime(0.14, t + 4.6);
      gainR.gain.linearRampToValueAtTime(0.02, t + 9.2);
    }, 9200);

    // Initial automations
    const t = audioCtx.currentTime;
    gainL.gain.linearRampToValueAtTime(0.14, t + 4.2);
    gainL.gain.linearRampToValueAtTime(0.02, t + 8.5);
    gainR.gain.linearRampToValueAtTime(0.14, t + 4.6);
    gainR.gain.linearRampToValueAtTime(0.02, t + 9.2);

    activeSounds.waves = {
      sourceL,
      gainL,
      filterL,
      pannerL,
      sourceR,
      gainR,
      filterR,
      pannerR,
      intervalL: waveTimerL,
      intervalR: waveTimerR,
      stop: () => {
        try { sourceL.stop(); } catch(e){}
        try { sourceL.disconnect(); } catch(e){}
        try { filterL.disconnect(); } catch(e){}
        try { gainL.disconnect(); } catch(e){}
        try { pannerL.disconnect(); } catch(e){}
        try { sourceR.stop(); } catch(e){}
        try { sourceR.disconnect(); } catch(e){}
        try { filterR.disconnect(); } catch(e){}
        try { gainR.disconnect(); } catch(e){}
        try { pannerR.disconnect(); } catch(e){}
        clearInterval(waveTimerL);
        clearInterval(waveTimerR);
      }
    };
  } 
  else if (type === 'brown') {
    const source = audioCtx.createBufferSource();
    source.buffer = getBrownNoiseBuffer();
    source.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;

    const gain = audioCtx.createGain();
    gain.gain.value = 0.35;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start();

    activeSounds.brown = { 
      source, 
      gain, 
      filter,
      stop: () => {
        try { source.stop(); } catch(e){}
        try { source.disconnect(); } catch(e){}
        try { filter.disconnect(); } catch(e){}
        try { gain.disconnect(); } catch(e){}
      }
    };
  }
}

function stopSound(type) {
  if (activeSounds[type]) {
    if (activeSounds[type].stop) {
      activeSounds[type].stop();
    }
    delete activeSounds[type];
  }
}

function setVolume(volume) {
  currentVolume = volume;
  if (masterGain) masterGain.gain.setTargetAtTime(volume, audioCtx.currentTime, 0.05);
}

/** The sound playing now, in the 128 levels that live wallpapers draw. Null when it is quiet. */
function soundLevels() {
  if (!analyser || !Object.keys(activeSounds).length) return null;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(bins);
  return Array.from({ length: 128 }, (_, i) => (bins[i] / 255) ** 2);
}

/** A few soft notes, for watering the plant and the end of a focus session. */
function chime(notes) {
  initAudio();
  notes.forEach((note, i) => {
    const at = audioCtx.currentTime + i * 0.16;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = note;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(at);
    osc.stop(at + 0.75);
  });
}
