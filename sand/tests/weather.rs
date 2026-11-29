//! The weather: water goes up off a lake as vapour, which high in the sky is cloud, which rains.
use sand::materials::{CLOUD, SNOW, STONE, VAPOUR, WATER};
use sand::world::World;

/// Every cell of water there is, in whatever form.
fn all(world: &World) -> usize {
    world.count(CLOUD) + world.count(WATER) + world.count(VAPOUR) + world.count(SNOW)
}

#[test]
fn a_warm_lake_open_to_the_sky_makes_clouds_high_up_and_none_of_its_water_is_lost() {
    let mut world = World::new(200, 150, 4);
    world.weathering = true;
    world.paint(STONE, 0, 149, 199, 149, 0, 100, false);
    for y in 125..149 {
        world.paint(WATER, 0, y, 199, y, 0, 100, false);
    }
    // warmed: water at room temperature does not go up
    for _ in 0..12000 / 3 {
        world.step();
    }
    assert_eq!(world.count(VAPOUR) + world.count(CLOUD), 0, "cool water lies as it is");
    let water = all(&world);
    // kept warm, as by a fire or lava under it
    for _ in 0..24 {
        for y in 100..149 {
            for x in 0..200 {
                if world.at(x, y) == WATER {
                    world.set_temperature(x, y, 75);
                }
            }
        }
        for _ in 0..500 {
            world.step();
        }
    }
    let rows: Vec<i32> = (0..150).filter(|&y| (0..200).any(|x| world.at(x, y) == CLOUD)).collect();
    println!("after 12,000 steps: {} cloud in rows {:?} to {:?}, {} vapour", world.count(CLOUD), rows.first(), rows.last(), world.count(VAPOUR));
    assert_eq!(all(&world), water, "none is lost");
    assert!(world.count(CLOUD) > 20, "clouds have formed");
    // high in the sky: none of it lower than a little under the cloud base (row 30)
    assert!(*rows.last().unwrap() < 45, "high up: lowest row {:?}", rows.last());
}

#[test]
fn a_cold_cloud_snows() {
    let mut world = World::new(160, 120, 6);
    world.weathering = true;
    world.paint(STONE, 0, 118, 159, 119, 1, 100, false);
    for y in 4..20 {
        world.paint(CLOUD, 40, y, 120, y, 0, 100, false);
        for x in 40..=120 {
            world.set_temperature(x, y, 10);
        }
    }
    for _ in 0..600 {
        world.step();
    }
    assert!(world.count(SNOW) > 20, "it snows: {} snow, {} water", world.count(SNOW), world.count(WATER));
}

#[test]
fn a_heavy_cloud_strikes_lightning_by_itself_now_and_then() {
    let mut world = World::new(300, 200, 8);
    world.weathering = true;
    world.paint(STONE, 0, 198, 299, 199, 1, 100, false);
    for y in 0..40 {
        world.paint(CLOUD, 40, y, 260, y, 0, 100, false);
    }
    for _ in 0..6000 {
        world.step();
    }
    println!("struck {} times in 6000 steps", world.heard(2));
    assert!(world.heard(2) > 0, "it strikes");
    assert!(world.heard(2) < 40, "but only now and then");
}
