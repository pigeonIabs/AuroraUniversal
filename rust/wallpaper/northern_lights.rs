use super::{Size, channel, dither};

type Noise = Vec<[u8; 256]>;

struct NoiseRow<'a> {
    top: &'a [u8; 256],
    bottom: &'a [u8; 256],
    fraction: f64,
}

fn quintic(x: f64) -> f64 {
    x * x * x * (x * (x * 6.0 - 15.0) + 10.0)
}

impl<'a> NoiseRow<'a> {
    fn new(noise: &'a Noise, y: f64) -> Self {
        let floor = y.floor();
        let row = floor as i32 as u8;
        Self {
            top: &noise[row as usize],
            bottom: &noise[row.wrapping_add(1) as usize],
            fraction: quintic(y - floor),
        }
    }

    fn sample(&self, x: f64) -> f64 {
        let floor = x.floor();
        let left = floor as i32 as u8;
        let right = left.wrapping_add(1) as usize;
        let left = left as usize;
        let fx = quintic(x - floor);
        let a = f64::from(self.top[left]) * (1.0 - fx) + f64::from(self.top[right]) * fx;
        let b = f64::from(self.bottom[left]) * (1.0 - fx) + f64::from(self.bottom[right]) * fx;
        (a * (1.0 - self.fraction) + b * self.fraction) / 255.0
    }
}

fn smooth(a: f64, b: f64, value: f64) -> f64 {
    let fraction = ((value - a) / (b - a)).clamp(0.0, 1.0);
    fraction * fraction * (3.0 - 2.0 * fraction)
}

struct Curtain<'a> {
    index: f64,
    sweep: f64,
    arc: NoiseRow<'a>,
    spread: NoiseRow<'a>,
    pockets: NoiseRow<'a>,
    drift: NoiseRow<'a>,
}

impl<'a> Curtain<'a> {
    fn new(noise: &'a Noise, index: f64, t: f64) -> Self {
        Self {
            index,
            sweep: 0.22 * (t * 0.065 + index).sin(),
            arc: NoiseRow::new(noise, index * 13.0 + t * 0.025),
            spread: NoiseRow::new(noise, t * 0.032),
            pockets: NoiseRow::new(noise, t * 0.035),
            drift: NoiseRow::new(noise, t * 0.021),
        }
    }

    fn radiance(
        &self,
        noise: &Noise,
        billow_row: &NoiseRow<'_>,
        px: f64,
        py: f64,
        t: f64,
    ) -> [f64; 3] {
        let k = self.index;
        let billow = billow_row.sample(px * 3.1 - t * 0.024);
        let x = px + 0.085 * (billow - 0.5) + (py - 0.4) * 0.055;
        let arc = 0.64 - k * 0.22 - (0.14 + k * 0.02) * x
            + (0.09 - k * 0.015) * (x * (8.5 - k * 1.4) - 0.9 + k * 2.7 + self.sweep).sin()
            + 0.10 * (self.arc.sample(x * 7.0 - t * 0.055) - 0.5);
        let depth = arc - py + 0.035 * (billow - 0.5);
        let spread = 0.12 + 0.075 * self.spread.sample(x * 4.6 + k * 17.0);
        let body = (depth - 0.07) / spread;
        let edge = (depth - 0.015) / 0.048;
        let veil = (-(body * body)).exp() * smooth(-0.15, 0.025, depth);
        let core = (-(edge * edge)).exp() * 0.13;
        let warp = x * 43.0 + billow * 3.5 + depth * 7.0;
        let silk = NoiseRow::new(noise, depth * 5.0 - t * 0.12 + k * 21.0).sample(warp);
        let finer = NoiseRow::new(noise, depth * 9.0 + t * 0.09).sample(warp * 1.93 + billow);
        let wisps = 0.74 + 0.18 * silk + 0.08 * finer;
        let pockets = 0.32 + 0.68 * self.pockets.sample(x * 6.0 - t * 0.045 + k * 11.0);
        let energy = (veil * 0.66 + core) * wisps * pockets * (1.0 - k * 0.34);
        let tint = smooth(0.015, 0.21, depth + k * 0.035);
        let drift = self.drift.sample(x * 2.3 + k * 7.0);
        [
            ((0.19 + 0.14 * drift * 0.48) * (1.0 - tint) + (0.32 + 0.11 * drift) * tint) * energy,
            ((0.48 + 0.06 * drift * 0.48) * (1.0 - tint) + (0.28 - 0.03 * drift) * tint) * energy,
            ((0.56 - 0.10 * drift * 0.48) * (1.0 - tint) + (0.56 - 0.08 * drift) * tint) * energy,
        ]
    }
}

#[derive(Default)]
pub(super) struct NorthernLights {
    size: Size,
    noise: Noise,
    xs: Vec<f64>,
    ys: Vec<f64>,
    grain: Vec<f64>,
    pixels: Vec<u8>,
}

impl NorthernLights {
    fn resize(&mut self, size: Size) {
        self.size = size;
        self.xs.clear();
        self.ys.clear();
        self.grain.clear();
        self.pixels.resize(size.width * size.height * 4, 255);
        let fit_x = (1.65 / size.aspect).max(1.0);
        let fit_y = (size.aspect / 1.65).max(1.0);
        self.xs.extend(
            (0..size.width).map(|x| ((x as f64 + 0.5) / size.width as f64 - 0.5) / fit_x + 0.5),
        );
        for y in 0..size.height {
            self.ys
                .push(((y as f64 + 0.5) / size.height as f64 - 0.4) / fit_y + 0.4);
            self.grain
                .extend((0..size.width).map(|x| dither(x, y, size.height)));
        }
    }

    pub(super) fn draw(&mut self, size: Size, t: f64) -> *const u8 {
        if size != self.size {
            self.resize(size);
        }
        if self.noise.is_empty() {
            let mut seed = 48117_u32;
            self.noise.resize(256, [0; 256]);
            for value in self.noise.iter_mut().flatten() {
                seed ^= seed << 13;
                seed ^= seed >> 17;
                seed ^= seed << 5;
                *value = (seed >> 24) as u8;
            }
        }

        // Fix the time-only noise rows for each curtain and sample them along x.
        let curtains = [
            Curtain::new(&self.noise, 0.0, t),
            Curtain::new(&self.noise, 1.0, t),
        ];
        for ((row, &py), grains) in self
            .pixels
            .chunks_exact_mut(size.width * 4)
            .zip(&self.ys)
            .zip(self.grain.chunks_exact(size.width))
        {
            let billow =
                [0.0, 1.0].map(|k| NoiseRow::new(&self.noise, py * 2.7 + t * 0.018 + k * 19.0));
            for ((pixel, &px), &grain) in row.chunks_exact_mut(4).zip(&self.xs).zip(grains) {
                let first = curtains[0].radiance(&self.noise, &billow[0], px, py, t);
                let second = curtains[1].radiance(&self.noise, &billow[1], px, py, t);
                for (c, output) in pixel[..3].iter_mut().enumerate() {
                    *output = channel((first[c] + second[c]) * 255.0 + grain);
                }
            }
        }
        self.pixels.as_ptr()
    }
}
