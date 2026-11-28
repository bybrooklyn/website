use sand::materials::{OIL, STONE, WATER};
use sand::world::{World, material};
fn main() {
    let mut w = World::new(80, 90, 7);
    w.paint(STONE, 0, 89, 79, 89, 0, 100, false);
    for y in 30..89 { w.paint(WATER, 0, y, 79, y, 0, 100, false); }
    for y in 76..88 { w.paint(OIL, 32, y, 47, y, 0, 100, true); }
    for s in 0..=150 {
        if s % 15 == 0 {
            println!("step {s}");
            for y in (24..90).step_by(3) { let row: String = (0..80).step_by(2).map(|x| match material(w.get(x, y)) { m if m == OIL => '#', m if m == WATER => '.', 0 => ' ', _ => 'x' }).collect(); println!("{row}"); }
        }
        w.step();
    }
}
