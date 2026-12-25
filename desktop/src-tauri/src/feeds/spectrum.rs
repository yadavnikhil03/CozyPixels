//! Turns sound into the 128 levels that wallpapers draw.

pub const BANDS: usize = 128;
/// Lively's levels are 80 Hz apart, which covers up to 10 kHz.
const BAND_HZ: f32 = 80.0;
const SIZE: usize = 2048;
/// Brings levels to the range visualizers made for Lively expect: about 1 for loud music.
const GAIN: f32 = 9.0;

/// In-place radix-2 FFT. `SIZE` is a power of two.
fn fft(re: &mut [f32], im: &mut [f32]) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2;
    while len <= n {
        let (step_im, step_re) = (-std::f32::consts::TAU / len as f32).sin_cos();
        for start in (0..n).step_by(len) {
            let (mut w_re, mut w_im) = (1.0, 0.0);
            for k in start..start + len / 2 {
                let other = k + len / 2;
                let (t_re, t_im) = (re[other] * w_re - im[other] * w_im, re[other] * w_im + im[other] * w_re);
                (re[other], im[other]) = (re[k] - t_re, im[k] - t_im);
                re[k] += t_re;
                im[k] += t_im;
                (w_re, w_im) = (w_re * step_re - w_im * step_im, w_re * step_im + w_im * step_re);
            }
        }
        len *= 2;
    }
}

pub struct Spectrum {
    rate: f32,
    /// The latest sound, oldest first.
    samples: std::collections::VecDeque<f32>,
    levels: [f32; BANDS],
}

impl Spectrum {
    pub fn new(rate: u32) -> Self {
        Self { rate: rate as f32, samples: std::iter::repeat(0.0).take(SIZE).collect(), levels: [0.0; BANDS] }
    }

    pub fn push(&mut self, sample: f32) {
        self.samples.pop_front();
        self.samples.push_back(if sample.is_finite() { sample } else { 0.0 });
    }

    pub fn is_silent(&self) -> bool {
        self.levels.iter().all(|l| *l < 0.001)
    }

    /// Rises at once and falls gently, so bars don't flicker.
    pub fn levels(&mut self) -> Vec<f32> {
        let window = |i: usize| 0.5 - 0.5 * (std::f32::consts::TAU * i as f32 / SIZE as f32).cos();
        let mut re: Vec<f32> = self.samples.iter().enumerate().map(|(i, s)| s * window(i)).collect();
        let mut im = vec![0.0; SIZE];
        fft(&mut re, &mut im);
        let bin_hz = self.rate / SIZE as f32;
        for (band, level) in self.levels.iter_mut().enumerate() {
            let from = ((band as f32 * BAND_HZ / bin_hz) as usize).max(1);
            let to = (((band + 1) as f32 * BAND_HZ / bin_hz) as usize).max(from + 1).min(SIZE / 2);
            // 4 / SIZE undoes the transform and the window, leaving the amplitude of a pure tone.
            let peak = (from..to).map(|i| re[i].hypot(im[i])).fold(0.0, f32::max) * 4.0 / SIZE as f32;
            *level = (peak * GAIN).max(*level * 0.72);
        }
        self.levels.iter().map(|l| (l * 1000.0).round() / 1000.0).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(hz: f32, volume: f32) -> Vec<f32> {
        let mut spectrum = Spectrum::new(48_000);
        for i in 0..SIZE {
            spectrum.push(volume * (std::f32::consts::TAU * hz * i as f32 / 48_000.0).sin());
        }
        spectrum.levels()
    }

    #[test]
    fn a_tone_shows_up_in_its_own_band() {
        for hz in [200.0, 1000.0, 5000.0] {
            let levels = tone(hz, 0.1);
            let loudest = (0..BANDS).max_by(|a, b| levels[*a].total_cmp(&levels[*b])).unwrap();
            assert_eq!(loudest, (hz / BAND_HZ) as usize, "{hz}");
            assert!((levels[loudest] - 0.1 * GAIN).abs() < 0.2, "{hz}: {}", levels[loudest]);
            assert!(levels[(loudest + 40) % BANDS] < 0.05);
        }
    }

    #[test]
    fn silence_fades_to_nothing() {
        let mut spectrum = Spectrum::new(44_100);
        (0..SIZE).for_each(|i| spectrum.push((i as f32 * 0.3).sin()));
        spectrum.levels();
        assert!(!spectrum.is_silent());
        (0..SIZE).for_each(|_| spectrum.push(0.0));
        (0..60).for_each(|_| drop(spectrum.levels()));
        assert!(spectrum.is_silent());
    }
}
