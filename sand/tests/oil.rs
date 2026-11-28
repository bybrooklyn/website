//! Oil under water comes up as a blob, not all at once, and spreads over the top.
use sand::materials::{OIL, STONE, WATER};
use sand::world::{World, material};

#[test]
fn oil_let_go_under_water_rises_as_a_blob_and_spreads_over_the_top() {
    let mut world = World::new(80, 90, 7);
    world.paint(STONE, 0, 89, 79, 89, 0, 100, false);
    for y in 30..89 {
        world.paint(WATER, 0, y, 79, y, 0, 100, false);
    }
    for y in 76..88 {
        world.paint(OIL, 32, y, 47, y, 0, 100, true);
    }
    let oil = world.count(OIL);
    let rows = |world: &World| {
        let found: Vec<i32> = (0..90).filter(|&y| (0..80).any(|x| material(world.get(x, y)) == OIL)).collect();
        (*found.first().unwrap(), *found.last().unwrap())
    };
    for _ in 0..20 {
        world.step();
    }
    // after a third of a second it has risen some way, still in one piece
    let (top, bottom) = rows(&world);
    assert!(top > 40 && top < 70, "rising, top at {top}");
    assert!(bottom - top < 20, "together: rows {top} to {bottom}");
    for _ in 0..400 {
        world.step();
    }
    // and in the end it lies over the water, all of it
    let (top, bottom) = rows(&world);
    assert_eq!(world.count(OIL), oil);
    assert!(top >= 26 && bottom <= 33, "a layer on top: rows {top} to {bottom}");
}
