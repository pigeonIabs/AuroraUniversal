mod northern_lights;

use std::cell::RefCell;

thread_local! {
    static LIGHTS: RefCell<northern_lights::NorthernLights> = RefCell::new(northern_lights::NorthernLights::default());
}

#[derive(Clone, Copy, Default, PartialEq)]
struct Size {
    width: usize,
    height: usize,
    aspect: f64,
}

fn dither(x: usize, y: usize, height: usize) -> f64 {
    let value = (x as f64 + 0.5) * 0.06711056 + ((height - y) as f64 - 0.5) * 0.00583715;
    let grain = 52.9829189 * (value - value.floor());
    grain - grain.floor() - 0.5
}

fn channel(value: f64) -> u8 {
    // Match the ties-to-even conversion of Uint8ClampedArray.
    value.round_ties_even() as u8
}

#[unsafe(no_mangle)]
extern "C" fn render_lights(width: usize, height: usize, aspect: f64, time: f64) -> *const u8 {
    LIGHTS.with_borrow_mut(|lights| {
        lights.draw(
            Size {
                width,
                height,
                aspect,
            },
            time,
        )
    })
}
