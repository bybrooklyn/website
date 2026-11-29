//! A world grown larger, as the window it is shown in grows: everything kept, on the same floor.
use sand::materials::{SAND, STONE, WATER};
use sand::world::World;

#[test]
fn a_world_grown_larger_keeps_everything_on_the_same_floor_in_the_middle() {
    let mut world = World::new(100, 60, 3);
    world.paint(STONE, 0, 59, 99, 59, 0, 100, false);
    for y in 40..59 {
        world.paint(SAND, 10, y, 30, y, 0, 100, false);
        world.paint(WATER, 60, y, 90, y, 0, 100, false);
    }
    for _ in 0..200 {
        world.step();
    }
    let counts = |world: &World| (world.count(STONE), world.count(SAND), world.count(WATER));
    let before = counts(&world);
    let sand_at = world.at(20, 58);
    world.grow(160, 90);
    assert_eq!((world.width, world.height), (160, 90));
    assert_eq!(counts(&world), before, "nothing lost");
    // on the same floor (the last row), moved across by half the room gained
    assert_eq!(world.at(20 + 30, 58 + 30), sand_at);
    assert!((0..160).filter(|&x| world.at(x, 89) == STONE).count() == 100);
    for _ in 0..300 {
        world.step();
    }
    assert_eq!(counts(&world), before, "and it goes on as before");
    // never smaller
    world.grow(50, 50);
    assert_eq!((world.width, world.height), (160, 90));
}
