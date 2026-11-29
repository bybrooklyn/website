//! What each material is: one line each in `MATERIALS`, and what a material becomes, alone or beside
//! a neighbor, in `REACTIONS`. A material is added by adding a line and a constant for its number,
//! and what it does by adding lines to the reactions; nothing else in the engine names a material,
//! except that empty is 0 and the two kinds of edge are known by their numbers.
//!
//! How a cell moves comes from its kind alone: powders fall and slide off slopes, liquids fall and
//! spread sideways, gases rise and spread, fire rises and flickers, solids stay. Density decides who
//! sinks through whom: a falling cell may pass through a lighter liquid, gas or flame, and a rising
//! one through a heavier gas.
//!
//! Temperature is a number from 0 to 255 in each cell, room temperature being `ROOM`. It spreads to
//! neighbors (`heat.rs`) as fast as the slower of the two conducts. Heat is kept: a cell carries its
//! own when it moves, and only the lines of `REACTIONS` that say so, and the materials that warm or
//! cool themselves, make or take any. Melting and boiling store heat in the water or steam made
//! (`latent`), which freezing and condensing give back, so a cell's heat is its temperature plus
//! what its material stores.

/// How a material moves.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    /// Nothing: any material may move into it.
    Empty,
    /// Stays where it is put.
    Solid,
    /// Falls, and slides off a slope steeper than it can hold.
    Powder,
    /// Falls, then spreads sideways toward somewhere lower.
    Liquid,
    /// Rises, then spreads sideways toward somewhere higher.
    Gas,
    /// The edge of a world open at its edges: whatever moves into it is gone.
    Void,
    /// Rises and flickers from side to side, and never spreads.
    Fire,
    /// Lightning: runs down through the air, jagged, many cells in a step, leaving light behind it.
    Bolt,
}

/// One material: how it moves, how heavy it is, how it holds heat, and how it is drawn.
pub struct Material {
    /// Its name, as the page shows it.
    pub name: &'static str,
    /// How it moves.
    pub kind: Kind,
    /// How heavy it is. A falling cell passes through a lighter liquid, gas or flame; a rising gas
    /// through a heavier gas.
    pub density: u8,
    /// For a powder, how many open cells there must be under the cell beside it before a grain
    /// slides there: 1 piles at 45 degrees, 2 at about 63, 3 at about 72. 0 never slides.
    pub slide: u8,
    /// For a powder, how likely a grain that has just landed on a step is to roll on over it
    /// when the slope goes on below, in 256ths. A powder that rolls at all also rolls, at rest
    /// or not, off any slope steeper than about 37 degrees (`ROLL_ALONG`): sand's heaps rest
    /// near 35 degrees, not at the 45 its sliding alone would hold.
    pub roll: u8,
    /// For a liquid, how many cells along it runs in one step, down a slope or toward somewhere
    /// lower; for a gas, how many cells sideways it looks for somewhere to go.
    pub spread: u8,
    /// The most cells it falls (or, for a gas, rises) in one step. A falling cell gathers speed, a
    /// cell more each step, up to this.
    pub fall: u8,
    /// How likely a liquid is to slide or spread in a step, in 256ths; 0 is every step. Lava is
    /// slow: it falls freely but creeps sideways.
    pub pace: u8,
    /// For a powder, how likely a falling grain is to go down to a side and not straight, in 256ths,
    /// so that it drifts as it falls, as a flake does. For a gas, more than 0 means it hovers: it does
    /// not rise, and now and then drifts a cell to a side, as a cloud does.
    pub drift: u8,
    /// Whether the levelling pass carries it through a connected body (`level.rs`), so that it
    /// finds one level in joined vessels: 0 not, 1 until its surface is level, as water's is. A
    /// thick liquid that spreads under its own weight but stops while still some cells deep is
    /// more: its surface comes to rest up to this many cells less one uneven. Lava is 4.
    pub level: u8,
    /// How readily heat passes through it, from 0 (not at all) to 32. Heat crosses between two
    /// neighbors as fast as the slower of them lets it.
    pub conduct: u8,
    /// The temperature it is made at by the brush.
    pub made: u8,
    /// Heat it stores beyond its temperature, given back when it changes into something that
    /// stores less: water stores what melting took, steam what boiling took as well.
    pub latent: u8,
    /// Heat it makes (more than 0) or loses (less than 0) each step by itself, until it reaches
    /// `toward`: burning wood keeps itself hot, a flame cools as it rises.
    pub warms: i8,
    /// The temperature its warming or cooling stops at.
    pub toward: u8,
    /// Whether it lets air reach what burns beside it: a solid or liquid catches fire only with
    /// one of these beside it.
    pub airy: bool,
    /// How its shade is chosen: 0 by chance when it is made; 1 by its temperature, so a flame and
    /// lava are brighter the hotter they are, its lowest three bits kept from when it was made as a
    /// grain the page draws darker, so lava is seen to flow; 2 by its temperature with a flicker each step; 3 by
    /// the brush, as a stripe of a flag, which it keeps wherever it goes (`STRIPE`); 4 it fades:
    /// made near full, it loses `FADE` or a little more each step, and is drawn as faint as its
    /// shade is low (`DRAW_FADE`), so smoke thins softly rather than going out grain by grain.
    pub glow: u8,
    /// Its color, red, green, blue and opacity, for a shade halfway along.
    pub color: [u8; 4],
    /// How far its shade moves each of red, green and blue, from darkest to lightest.
    pub vary: [u8; 3],
    /// Offered to the visitor's brush.
    pub paint: bool,
}

/// How far along a slope a powder that rolls looks: it rolls when the ground this many cells along
/// is this many cells lower, so a slope of three in four (about 37 degrees) holds and 45 does not.
pub const ROLL_ALONG: u8 = 4;

/// Room temperature: what empty air and everything the brush lays cold are made at.
pub const ROOM: u8 = 40;

/// Nothing. Always 0, which lets runs of empty cells be found four at a time.
pub const EMPTY: u8 = 0;
/// A powder that piles at about 35 degrees and sinks through water.
pub const SAND: u8 = 1;
/// A liquid that levels, freezes and boils.
pub const WATER: u8 = 2;
/// A solid that acid eats.
pub const STONE: u8 = 3;
/// A powder that holds a steeper slope than sand, and soaks up water.
pub const DIRT: u8 = 4;
/// A gas that rises, gathers under whatever is above it, and condenses as it cools.
pub const STEAM: u8 = 5;
/// The edge of a walled world, around its outside.
pub const WALL: u8 = 6;
/// The edge of a world open at its edges.
pub const VOID: u8 = 7;
/// A solid that burns slowly once hot enough.
pub const WOOD: u8 = 8;
/// A liquid lighter than water that burns fast.
pub const OIL: u8 = 9;
/// A slow, heavy, hot liquid that hardens to stone as it cools.
pub const LAVA: u8 = 10;
/// A solid that melts.
pub const ICE: u8 = 11;
/// A gas that rises and thins to nothing.
pub const SMOKE: u8 = 12;
/// A flame: rises, flickers, cools and dies.
pub const FIRE: u8 = 13;
/// A liquid that eats stone, wood and dirt and is used up doing it.
pub const ACID: u8 = 14;
/// Dirt that has soaked up water: it holds a steeper slope, and dries when hot.
pub const WET_DIRT: u8 = 15;
/// Wood that is burning: it keeps itself hot, gives off flames, and burns away to ash.
pub const EMBER: u8 = 16;
/// What burnt wood leaves: a light powder that floats.
pub const ASH: u8 = 17;
/// Sand in the colors of a flag: sand in every way but its shade, which is a stripe's color.
pub const PRIDE: u8 = 18;
/// Oil that is burning: it keeps itself hot, gives off flames for a few seconds, and burns away.
pub const BURNING_OIL: u8 = 19;
/// What lava that meets water, or hardens floating on molten lava, becomes: loose stone that falls and
/// settles, rather than a fixed slab. Lighter than lava, so a crust of it floats on a pool; heavier than
/// water, so it sinks in a lake.
pub const ROCK: u8 = 20;

/// A light, cold powder that drifts as it falls, lies in heaps, floats on water and melts.
pub const SNOW: u8 = 21;
/// A powder that dissolves in water, making brine, and melts the ice and snow it touches.
pub const SALT: u8 = 22;
/// Water with salt in it: heavier than water, never freezing, and leaving its salt when it boils.
pub const BRINE: u8 = 23;
/// A thick, heavy liquid that creeps and rests in a mound, and dries to wet dirt when hot.
pub const MUD: u8 = 24;
/// A clear solid: what sand becomes where lava or lightning fuses it.
pub const GLASS: u8 = 25;
/// A gas that hovers where it is put and rains itself away.
pub const CLOUD: u8 = 26;
/// Lightning: it runs down to what is under it, sets alight what burns, fuses sand and boils water.
pub const BOLT: u8 = 27;
/// The light lightning leaves along its way, gone in a few steps.
pub const FLASH: u8 = 28;
/// What acid gives off as it eats: a pale gas that bubbles up through the acid, rises and fades.
pub const FUMES: u8 = 29;
/// Water in the air, unseen but for a faint haze: it rises off water lying open to the sky, and high
/// in the sky, where the air is cold, it is cloud (`World::weather`, `World::vapour`).
pub const VAPOUR: u8 = 30;
/// A dark powder that a flame, an ember or enough heat sets off: it goes up in a flash at once, flinging
/// what lies round it outward and setting off the gunpowder beside it, so a trail of it burns along as a
/// fuse (`World::blast`).
pub const GUNPOWDER: u8 = 31;
/// A black solid that is slow to light and, once alight, burns for a long time, very hot.
pub const COAL: u8 = 32;
/// Coal alight: it keeps itself very hot, gives off small flames, and burns down to ash slowly.
pub const BURNING_COAL: u8 = 33;
/// A heavy gas that burns: it pours and pools low as a liquid does, thin as air, and a flame, an ember,
/// lava or lightning sets the whole of it alight in a sheet.
pub const GAS: u8 = 34;

/// The shade a material with `glow` 3 is given picks its color: a stripe's number times 4, with
/// the lowest two bits a slight shade of its own, so stripes of 64 colors can be poured.
pub const STRIPE: u8 = 4;
/// The most stripe colors there are.
pub const STRIPES: u8 = 64;

/// The least a material that fades (`glow` 4) loses of its shade in a step; by chance up to three more.
pub const FADE: u32 = 3;

/// The shade a cell of material `m` is made with, from a number by chance: by chance, or for one that
/// fades nearly full, so that it fades from as thick as it can be.
pub const fn made_shade(m: u8, roll: u32) -> u32 {
    if (m as usize) < MATERIALS.len() && MATERIALS[m as usize].glow == 4 { 255 - (roll & 31) } else { roll & 0xff }
}

/// Every material, by its number.
pub const MATERIALS: &[Material] = &[
    Material { name: "empty", kind: Kind::Empty, density: 0, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 0, warms: -1, toward: ROOM, airy: true, glow: 0, color: [0, 0, 0, 0], vary: [0, 0, 0], paint: false },
    Material { name: "sand", kind: Kind::Powder, density: 160, slide: 1, roll: 220, spread: 0, fall: 12, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [227, 198, 147, 255], vary: [46, 45, 44], paint: true },
    Material { name: "water", kind: Kind::Liquid, density: 100, slide: 0, roll: 0, spread: 12, fall: 12, pace: 0, drift: 0, level: 1, conduct: 32, made: ROOM, latent: 8, warms: 0, toward: 0, airy: false, glow: 0, color: [58, 132, 202, 235], vary: [26, 24, 27], paint: true },
    Material { name: "stone", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 24, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [102, 104, 117, 255], vary: [40, 40, 40], paint: true },
    Material { name: "dirt", kind: Kind::Powder, density: 150, slide: 2, roll: 0, spread: 0, fall: 12, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [126, 76, 56, 255], vary: [43, 39, 38], paint: true },
    Material { name: "steam", kind: Kind::Gas, density: 4, slide: 0, roll: 0, spread: 3, fall: 1, pace: 0, drift: 0, level: 1, conduct: 2, made: 160, latent: 28, warms: 0, toward: 0, airy: true, glow: 0, color: [236, 238, 249, 240], vary: [20, 20, 16], paint: true },
    Material { name: "wall", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 0, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [0, 0, 0, 0], vary: [0, 0, 0], paint: false },
    Material { name: "void", kind: Kind::Void, density: 0, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 0, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [0, 0, 0, 0], vary: [0, 0, 0], paint: false },
    Material { name: "wood", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 24, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [171, 124, 60, 255], vary: [38, 36, 39], paint: true },
    Material { name: "oil", kind: Kind::Liquid, density: 80, slide: 0, roll: 0, spread: 10, fall: 11, pace: 0, drift: 0, level: 1, conduct: 16, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [102, 44, 107, 240], vary: [23, 23, 23], paint: true },
    Material { name: "lava", kind: Kind::Liquid, density: 200, slide: 0, roll: 0, spread: 3, fall: 6, pace: 96, drift: 0, level: 8, conduct: 4, made: 250, latent: 0, warms: 0, toward: 0, airy: false, glow: 1, color: [137, 50, 25, 255], vary: [246, 207, 31], paint: true },
    Material { name: "ice", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 32, made: 0, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [146, 223, 242, 245], vary: [20, 20, 20], paint: true },
    Material { name: "smoke", kind: Kind::Gas, density: 3, slide: 0, roll: 0, spread: 3, fall: 2, pace: 0, drift: 0, level: 0, conduct: 10, made: 90, latent: 0, warms: 0, toward: 0, airy: true, glow: 4, color: [177, 164, 194, 235], vary: [37, 37, 39], paint: true },
    Material { name: "fire", kind: Kind::Fire, density: 1, slide: 0, roll: 0, spread: 0, fall: 3, pace: 0, drift: 0, level: 0, conduct: 2, made: 230, latent: 0, warms: -2, toward: 0, airy: true, glow: 1, color: [250, 120, 40, 255], vary: [30, 255, 110], paint: true },
    Material { name: "acid", kind: Kind::Liquid, density: 110, slide: 0, roll: 0, spread: 10, fall: 12, pace: 0, drift: 0, level: 1, conduct: 28, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [152, 227, 107, 230], vary: [31, 33, 33], paint: true },
    Material { name: "wet dirt", kind: Kind::Powder, density: 170, slide: 3, roll: 0, spread: 0, fall: 12, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 8, warms: 0, toward: 0, airy: false, glow: 0, color: [75, 44, 33, 255], vary: [27, 25, 25], paint: false },
    Material { name: "ember", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 20, made: 200, latent: 0, warms: 16, toward: 200, airy: false, glow: 2, color: [130, 42, 24, 255], vary: [220, 120, 50], paint: false },
    Material { name: "ash", kind: Kind::Powder, density: 40, slide: 1, roll: 0, spread: 0, fall: 2, pace: 0, drift: 64, level: 0, conduct: 6, made: ROOM, latent: 0, warms: 0, toward: 0, airy: true, glow: 0, color: [152, 146, 133, 255], vary: [30, 31, 30], paint: false },
    Material { name: "pride sand", kind: Kind::Powder, density: 160, slide: 1, roll: 220, spread: 0, fall: 12, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 3, color: [227, 198, 147, 255], vary: [40, 40, 40], paint: true },
    Material { name: "burning oil", kind: Kind::Liquid, density: 80, slide: 0, roll: 0, spread: 10, fall: 11, pace: 0, drift: 0, level: 1, conduct: 16, made: 185, latent: 0, warms: 16, toward: 185, airy: false, glow: 2, color: [241, 105, 53, 245], vary: [60, 90, 30], paint: false },
    Material { name: "rock", kind: Kind::Powder, density: 190, slide: 1, roll: 0, spread: 0, fall: 14, pace: 0, drift: 0, level: 0, conduct: 24, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [69, 78, 91, 255], vary: [31, 32, 33], paint: false },
    Material { name: "snow", kind: Kind::Powder, density: 30, slide: 1, roll: 0, spread: 0, fall: 2, pace: 0, drift: 96, level: 0, conduct: 8, made: 0, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [246, 250, 255, 255], vary: [14, 10, 6], paint: true },
    Material { name: "salt", kind: Kind::Powder, density: 140, slide: 1, roll: 0, spread: 0, fall: 12, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [240, 196, 216, 255], vary: [22, 26, 22], paint: true },
    Material { name: "brine", kind: Kind::Liquid, density: 106, slide: 0, roll: 0, spread: 12, fall: 12, pace: 0, drift: 0, level: 1, conduct: 32, made: ROOM, latent: 8, warms: 0, toward: 0, airy: false, glow: 0, color: [72, 170, 150, 235], vary: [22, 24, 24], paint: false },
    Material { name: "mud", kind: Kind::Liquid, density: 130, slide: 0, roll: 0, spread: 2, fall: 5, pace: 48, drift: 0, level: 6, conduct: 14, made: ROOM, latent: 16, warms: 0, toward: 0, airy: false, glow: 0, color: [116, 108, 56, 255], vary: [26, 24, 20], paint: true },
    Material { name: "glass", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 16, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [176, 240, 196, 120], vary: [18, 14, 18], paint: true },
    Material { name: "cloud", kind: Kind::Gas, density: 6, slide: 0, roll: 0, spread: 3, fall: 1, pace: 0, drift: 1, level: 0, conduct: 2, made: ROOM, latent: 8, warms: 0, toward: 0, airy: true, glow: 0, color: [214, 207, 218, 232], vary: [14, 14, 16], paint: true },
    Material { name: "lightning", kind: Kind::Bolt, density: 255, slide: 0, roll: 0, spread: 0, fall: 24, pace: 0, drift: 0, level: 0, conduct: 0, made: 250, latent: 0, warms: -30, toward: 0, airy: true, glow: 1, color: [252, 252, 174, 255], vary: [0, 0, 0], paint: true },
    Material { name: "flash", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 0, made: 255, latent: 0, warms: -50, toward: 0, airy: true, glow: 1, color: [252, 252, 174, 255], vary: [0, 0, 0], paint: false },
    Material { name: "fumes", kind: Kind::Gas, density: 2, slide: 0, roll: 0, spread: 3, fall: 2, pace: 0, drift: 0, level: 0, conduct: 10, made: ROOM, latent: 0, warms: 0, toward: 0, airy: true, glow: 4, color: [160, 200, 130, 210], vary: [0, 0, 0], paint: false },
    Material { name: "vapour", kind: Kind::Gas, density: 2, slide: 0, roll: 0, spread: 3, fall: 2, pace: 0, drift: 0, level: 0, conduct: 2, made: ROOM, latent: 8, warms: -2, toward: ROOM, airy: true, glow: 0, color: [170, 190, 235, 0], vary: [0, 0, 0], paint: false },
    Material { name: "gunpowder", kind: Kind::Powder, density: 120, slide: 1, roll: 0, spread: 0, fall: 12, pace: 0, drift: 0, level: 0, conduct: 12, made: ROOM, latent: 0, warms: 0, toward: 0, airy: true, glow: 0, color: [28, 34, 64, 255], vary: [26, 24, 28], paint: true },
    Material { name: "coal", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 10, made: ROOM, latent: 0, warms: 0, toward: 0, airy: false, glow: 0, color: [20, 20, 24, 255], vary: [16, 16, 18], paint: true },
    Material { name: "burning coal", kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, conduct: 30, made: 230, latent: 0, warms: 16, toward: 240, airy: false, glow: 2, color: [150, 36, 20, 255], vary: [200, 110, 40], paint: false },
    Material { name: "gas", kind: Kind::Liquid, density: 5, slide: 0, roll: 0, spread: 12, fall: 3, pace: 0, drift: 0, level: 1, conduct: 2, made: ROOM, latent: 0, warms: 0, toward: 0, airy: true, glow: 0, color: [236, 200, 110, 44], vary: [10, 10, 10], paint: true },
];

/// In a reaction, a neighbor of any material that lets air in (`airy`).
pub const OPEN: u8 = 254;
/// In a reaction, no neighbor: the material changes on its own.
pub const ALONE: u8 = 253;
/// In a reaction, what the neighbor becomes when it stays as it was.
pub const SAME: u8 = 255;

/// How the temperatures of what a reaction makes are found. Neither way makes or takes heat
/// beyond `hot`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Heat {
    /// Each cell keeps its temperature, less what its new material stores more than its old one:
    /// ice that melts is that much cooler as water.
    Kept,
    /// The two cells share their heat evenly, less what the new materials store: the steam of
    /// water thrown on lava is as hot as the stone it leaves.
    Shared,
    /// What the neighbor becomes carries the cell's heat away, less what it stores more, and the
    /// cell takes the neighbor's: the steam that leaves drying dirt is as hot as the dirt was.
    Carried,
    /// As `Shared`, less this much heat, carried off by what the line says escapes: the steam that
    /// boils out of wet dirt under lava and away through the ground.
    Lost(u8),
}

/// One line of what a material becomes: the cell `a`, when its temperature is from `above` to
/// `below`, alone or beside a neighbor `b` on one of its four sides, by `chance` in 1024 each step,
/// becomes `a_becomes` and the neighbor `b_becomes`.
pub struct Reaction {
    /// The cell.
    pub a: u8,
    /// Its neighbor: a material, `OPEN` for anything airy, or `ALONE`.
    pub b: u8,
    /// The coldest the cell may be for it to happen.
    pub above: u8,
    /// The hottest the cell may be for it to happen.
    pub below: u8,
    /// What the cell becomes.
    pub a_becomes: u8,
    /// What the neighbor becomes, or `SAME`.
    pub b_becomes: u8,
    /// How likely it is in one step, in 1024ths; `ALWAYS` is every time.
    pub chance: u16,
    /// How the temperatures after are found.
    pub heat: Heat,
    /// Heat made: what catches fire starts at least this hot (the neighbor if it changes, else the
    /// cell). 0 makes none.
    pub hot: u8,
    /// Whether the cell must be at rest, not falling: lava hardens where it lands, not in the air.
    pub resting: bool,
    /// Whether it happens only to a cell that fades (`glow` 4) once it has faded away: smoke thins
    /// to nothing.
    pub faded: bool,
    /// For a line of a cell at rest, what must hold it up: `ANY_GROUND`, `SOLID_GROUND` (a solid) or
    /// `AFLOAT` (loose ground: a powder, or a liquid at least as heavy as it). Lava hardening on solid
    /// ground makes stone; on loose ground, such as molten lava or the rock it has already made, loose
    /// rock, which floats on lava as a crust and falls when what holds it up is gone, where a fixed slab
    /// of stone would be left hanging.
    pub ground: u8,
}

/// A line of a cell at rest happens whatever holds it up.
pub const ANY_GROUND: u8 = 0;
/// A line of a cell at rest happens only where a solid holds it up.
pub const SOLID_GROUND: u8 = 1;
/// A line of a cell at rest happens only where loose ground holds it up: a powder, or a liquid at least as heavy.
pub const AFLOAT: u8 = 2;

/// The chance of a line that happens every time its cell is visited and can.
pub const ALWAYS: u16 = 1024;

/// A line of `REACTIONS`, written short.
#[allow(clippy::too_many_arguments)]
const fn line(a: u8, b: u8, above: u8, below: u8, a_becomes: u8, b_becomes: u8, chance: u16, heat: Heat, hot: u8) -> Reaction {
    Reaction { a, b, above, below, a_becomes, b_becomes, chance, heat, hot, resting: false, faded: false, ground: ANY_GROUND }
}

/// A line of `REACTIONS` for a cell that has faded away.
const fn once_faded(line: Reaction) -> Reaction {
    Reaction { faded: true, ..line }
}

/// A line of `REACTIONS` for a cell at rest only, held up by `ground`.
const fn resting(line: Reaction, ground: u8) -> Reaction {
    Reaction { resting: true, ground, ..line }
}

/// Every reaction, those of one material together. A cell tries its lines in order each step and
/// the first that happens is the one; a line with a neighbor picks one of the four sides by chance
/// among those that match.
pub const REACTIONS: &[Reaction] = &[
    // water freezes when cold and boils when hot; what melting and boiling store is given back
    line(WATER, ALONE, 0, 12, ICE, SAME, ALWAYS, Heat::Kept, 0),
    line(WATER, ALONE, 80, 255, STEAM, SAME, ALWAYS, Heat::Kept, 0),
    // dirt soaks up the water it touches, one cell of water to one of dirt
    line(DIRT, WATER, 0, 255, WET_DIRT, EMPTY, 96, Heat::Shared, 0),
    // steam that cools turns back to water
    line(STEAM, ALONE, 0, 56, WATER, SAME, ALWAYS, Heat::Kept, 0),
    // wood hot enough, with air beside it, catches fire
    line(WOOD, OPEN, 90, 255, EMBER, SAME, 384, Heat::Kept, 0),
    // lava lights what burns where it touches it
    line(WOOD, LAVA, 0, 255, EMBER, SAME, 64, Heat::Kept, 0),
    // a flame licking wood lights it now and then, however cool the wood still is, but seldom: flames
    // climb a post over a few seconds, and do not light all of it in one
    line(WOOD, FIRE, 0, 255, EMBER, SAME, 12, Heat::Kept, 0),
    // and burning wood chars the wood it touches, slowly
    line(WOOD, EMBER, 0, 255, EMBER, SAME, 3, Heat::Kept, 0),
    // the light of lightning sets it alight
    line(WOOD, FLASH, 0, 255, EMBER, SAME, 512, Heat::Kept, 0),
    // oil hot enough, with air beside it, catches fire; so does oil a flame or lava touches, now and
    // then, so a flame may lick a slick a few times before it catches
    line(OIL, OPEN, 85, 255, BURNING_OIL, SAME, 512, Heat::Kept, 200),
    line(OIL, LAVA, 0, 255, BURNING_OIL, SAME, 256, Heat::Kept, 200),
    line(OIL, FIRE, 0, 255, BURNING_OIL, SAME, 192, Heat::Kept, 200),
    line(OIL, FLASH, 0, 255, BURNING_OIL, SAME, 512, Heat::Kept, 200),
    // water hardens the lava it touches now and then, into loose rock that sinks and settles, and boils
    // away; lava, heavier, sinks through the water as it does
    line(LAVA, WATER, 0, 255, ROCK, STEAM, 64, Heat::Shared, 0),
    // lava that cools hardens where it comes to rest; beside water, into loose rock that sinks
    resting(line(LAVA, WATER, 0, 100, ROCK, SAME, ALWAYS, Heat::Kept, 0), ANY_GROUND),
    resting(line(LAVA, ALONE, 0, 100, STONE, SAME, ALWAYS, Heat::Kept, 0), SOLID_GROUND),
    // on loose ground (molten lava, sand, rock), into loose rock, which floats on lava as a crust
    resting(line(LAVA, ALONE, 0, 100, ROCK, SAME, ALWAYS, Heat::Kept, 0), AFLOAT),
    // and fuses the sand it lies against to glass, now and then
    line(LAVA, SAND, 0, 255, SAME, GLASS, 24, Heat::Kept, 0),
    line(LAVA, PRIDE, 0, 255, SAME, GLASS, 24, Heat::Kept, 0),
    // ice that warms melts
    line(ICE, ALONE, 28, 255, WATER, SAME, ALWAYS, Heat::Kept, 0),
    // salt melts the ice it touches, into brine, and is used up
    line(ICE, SALT, 0, 255, BRINE, EMPTY, 48, Heat::Shared, 0),
    // smoke thins to nothing: it fades a little each step, and is gone once it has faded away
    once_faded(line(SMOKE, ALONE, 0, 255, EMPTY, SAME, ALWAYS, Heat::Kept, 0)),
    // a flame that has cooled dies, some of it to smoke; water puts it out with a hiss of steam
    line(FIRE, ALONE, 0, 60, EMPTY, SAME, ALWAYS, Heat::Kept, 0),
    line(FIRE, ALONE, 0, 90, SMOKE, SAME, 40, Heat::Kept, 0),
    line(FIRE, WATER, 0, 255, EMPTY, STEAM, 640, Heat::Shared, 0),
    // a flame still hot spreads into the air beside it, so flames from one place swell into a body of
    // fire and are drawn out into tongues, rather than rising as a thread of single sparks
    line(FIRE, EMPTY, 180, 255, SAME, FIRE, 160, Heat::Kept, 150),
    // acid eats stone, wood and dirt, which goes up in fumes that bubble up through it; each cell of
    // acid eats three or four before it is spent and goes up in fumes itself, so a pool of it bites a pit
    // where it lies and fizzes as it does
    line(ACID, STONE, 0, 255, SAME, FUMES, 32, Heat::Kept, 0),
    line(ACID, STONE, 0, 255, FUMES, EMPTY, 12, Heat::Kept, 0),
    line(ACID, ROCK, 0, 255, SAME, FUMES, 32, Heat::Kept, 0),
    line(ACID, ROCK, 0, 255, FUMES, EMPTY, 12, Heat::Kept, 0),
    line(ACID, WOOD, 0, 255, SAME, FUMES, 40, Heat::Kept, 0),
    line(ACID, WOOD, 0, 255, FUMES, EMPTY, 14, Heat::Kept, 0),
    line(ACID, DIRT, 0, 255, SAME, FUMES, 48, Heat::Kept, 0),
    line(ACID, DIRT, 0, 255, FUMES, EMPTY, 16, Heat::Kept, 0),
    line(ACID, WET_DIRT, 0, 255, SAME, FUMES, 48, Heat::Kept, 0),
    line(ACID, WET_DIRT, 0, 255, FUMES, EMPTY, 16, Heat::Kept, 0),
    // wet dirt that is hot dries, its water going up as steam into the air beside it
    line(WET_DIRT, EMPTY, 78, 255, DIRT, STEAM, 256, Heat::Carried, 0),
    // lava pressed against wet dirt hardens, boiling the water out of the dirt; that steam escapes
    // through the ground, taking its heat with it
    line(WET_DIRT, LAVA, 0, 255, DIRT, STONE, 128, Heat::Lost(90), 0),
    // burning wood is put out by water, gives off flames into the air beside it, and burns away to
    // smoke and some ash where air reaches it, so a post burns for some seconds from its skin inward;
    // with air or without it smoulders away to ash slowly, so wood buried under lava or sand does not
    // burn for ever
    line(EMBER, WATER, 0, 255, WOOD, STEAM, 512, Heat::Shared, 0),
    line(EMBER, EMPTY, 0, 255, SAME, FIRE, 56, Heat::Kept, 230),
    line(EMBER, OPEN, 0, 255, SMOKE, SAME, 6, Heat::Kept, 0),
    line(EMBER, OPEN, 0, 255, ASH, SAME, 2, Heat::Kept, 0),
    line(EMBER, ALONE, 0, 255, ASH, SAME, 1, Heat::Kept, 0),
    // burning oil gives off flames into the air above and beside it for a few seconds, its heat
    // and creeping into the oil beside it, and burns away to nothing or now and then to smoke
    line(BURNING_OIL, EMPTY, 0, 255, SAME, FIRE, 320, Heat::Kept, 230),
    line(BURNING_OIL, OIL, 0, 255, SAME, BURNING_OIL, 24, Heat::Kept, 185),
    line(BURNING_OIL, ALONE, 0, 255, SMOKE, SAME, 2, Heat::Kept, 0),
    line(BURNING_OIL, ALONE, 0, 255, EMPTY, SAME, 6, Heat::Kept, 0),
    // snow melts where it is warmed past room temperature, so a fall of it lies in the open for good
    // (room is warmer than ice melts at, and snow lying in it had always been melting away); it melts
    // at once where lava, a flame, burning wood or oil, or steam touches it, the two sharing their heat,
    // so the water is hot and often boils, and salt melts it into brine
    line(SNOW, ALONE, 44, 255, WATER, SAME, ALWAYS, Heat::Kept, 0),
    line(SNOW, LAVA, 0, 255, WATER, SAME, 384, Heat::Shared, 0),
    line(SNOW, FIRE, 0, 255, WATER, SAME, 384, Heat::Shared, 0),
    line(SNOW, EMBER, 0, 255, WATER, SAME, 256, Heat::Shared, 0),
    line(SNOW, BURNING_OIL, 0, 255, WATER, SAME, 256, Heat::Shared, 0),
    line(SNOW, STEAM, 0, 255, WATER, SAME, 128, Heat::Shared, 0),
    line(SNOW, SALT, 0, 255, BRINE, EMPTY, 96, Heat::Shared, 0),
    // salt dissolves in the water it touches: the water is brine, and the salt is gone into it
    line(SALT, WATER, 0, 255, EMPTY, BRINE, 96, Heat::Kept, 0),
    // brine that boils leaves its salt, its water going up as steam into the air beside it
    line(BRINE, EMPTY, 80, 255, SALT, STEAM, 512, Heat::Carried, 0),
    // mud that is hot dries to wet dirt, as wet dirt dries to dirt
    line(MUD, EMPTY, 78, 255, WET_DIRT, STEAM, 128, Heat::Carried, 0),
    // a cloud rains from its underside, by how thick it is over there (`World::billow`)
    // lightning that has spent itself is a burst of flame; before that it fuses the sand it has
    // reached, boils water, lights wood and oil, and melts ice and snow, a cell a step
    line(BOLT, ALONE, 0, 60, FIRE, SAME, ALWAYS, Heat::Kept, 200),
    line(BOLT, SAND, 0, 255, SAME, GLASS, 768, Heat::Kept, 0),
    line(BOLT, PRIDE, 0, 255, SAME, GLASS, 768, Heat::Kept, 0),
    line(BOLT, WATER, 0, 255, SAME, STEAM, 768, Heat::Kept, 120),
    line(BOLT, WOOD, 0, 255, SAME, EMBER, 768, Heat::Kept, 200),
    line(BOLT, OIL, 0, 255, SAME, BURNING_OIL, 768, Heat::Kept, 200),
    line(BOLT, ICE, 0, 255, SAME, WATER, 768, Heat::Kept, 40),
    line(BOLT, SNOW, 0, 255, SAME, WATER, 768, Heat::Kept, 40),
    // the light it leaves is gone as it fades
    line(FLASH, ALONE, 0, 60, EMPTY, SAME, ALWAYS, Heat::Kept, 0),
    // acid's fumes fade away as smoke does
    once_faded(line(FUMES, ALONE, 0, 255, EMPTY, SAME, ALWAYS, Heat::Kept, 0)),
    // coal is slow to light: hot enough with air beside it, by lava or lightning, by a flame now and then,
    // and by coal alight beside it, slowly
    line(COAL, OPEN, 150, 255, BURNING_COAL, SAME, 256, Heat::Kept, 0),
    line(COAL, FIRE, 0, 255, BURNING_COAL, SAME, 8, Heat::Kept, 230),
    line(COAL, LAVA, 0, 255, BURNING_COAL, SAME, 48, Heat::Kept, 230),
    line(COAL, FLASH, 0, 255, BURNING_COAL, SAME, 512, Heat::Kept, 230),
    line(COAL, BURNING_COAL, 0, 255, BURNING_COAL, SAME, 2, Heat::Kept, 0),
    // coal alight is put out by water, gives off small flames, and burns down to ash slowly
    line(BURNING_COAL, WATER, 0, 255, COAL, STEAM, 512, Heat::Shared, 0),
    line(BURNING_COAL, EMPTY, 0, 255, SAME, FIRE, 20, Heat::Kept, 230),
    line(BURNING_COAL, OPEN, 0, 255, ASH, SAME, 1, Heat::Kept, 0),
    // gas burns at a touch, the flame running through the whole of it
    line(GAS, FIRE, 0, 255, FIRE, SAME, 900, Heat::Kept, 240),
    line(GAS, FLASH, 0, 255, FIRE, SAME, ALWAYS, Heat::Kept, 250),
    line(GAS, EMBER, 0, 255, FIRE, SAME, 512, Heat::Kept, 240),
    line(GAS, LAVA, 0, 255, FIRE, SAME, 512, Heat::Kept, 240),
    line(GAS, BURNING_OIL, 0, 255, FIRE, SAME, 512, Heat::Kept, 240),
    line(GAS, BURNING_COAL, 0, 255, FIRE, SAME, 512, Heat::Kept, 240),
    line(GAS, ALONE, 200, 255, FIRE, SAME, ALWAYS, Heat::Kept, 240),
];

/// The reactions of `a` beside `b` (with `b` a material), in the order they are tried.
pub fn reactions(a: u8, b: u8) -> impl Iterator<Item = &'static Reaction> {
    let (start, end) = LINES[a as usize];
    REACTIONS[start as usize..end as usize].iter().filter(move |line| line.b == b || (line.b == OPEN && MATERIALS.get(b as usize).is_some_and(|m| m.airy)))
}

/// What each line does to the count of each material: -1 for what is used, +1 for what is made.
/// `SAME`, and a neighbor that is any airy material, are left out, as they do not change.
pub fn changes(line: &Reaction) -> [(u8, i32); 4] {
    let mut out = [(EMPTY, 0); 4];
    out[0] = (line.a, -1);
    out[1] = (if line.a_becomes == SAME { line.a } else { line.a_becomes }, 1);
    if line.b_becomes != SAME {
        out[2] = (line.b, -1);
        out[3] = (line.b_becomes, 1);
    }
    out
}

/// Where each material's lines begin and end in `REACTIONS`.
pub(crate) static LINES: [(u16, u16); 256] = lines();

const fn lines() -> [(u16, u16); 256] {
    let mut out = [(0u16, 0u16); 256];
    let mut at = 0;
    while at < REACTIONS.len() {
        let a = REACTIONS[at].a as usize;
        assert!(out[a].1 == 0 || out[a].1 as usize == at, "the lines of one material must be together");
        if out[a].1 == 0 {
            out[a].0 = at as u16;
        }
        out[a].1 = at as u16 + 1;
        at += 1;
    }
    out
}

/// What the step needs to know of a material, kept small and looked up by number.
#[derive(Clone, Copy)]
pub(crate) struct Props {
    pub kind: Kind,
    pub density: u8,
    pub slide: u8,
    pub roll: u8,
    pub spread: u8,
    pub fall: u8,
    pub pace: u8,
    pub drift: u8,
    pub level: u8,
    /// Whether a visit has anything to do besides moving it: lines, or a shade that follows heat.
    pub acts: bool,
    /// The temperatures, around room temperature, at which none of its lines can happen: water
    /// between freezing and boiling. A visit there skips its lines. Empty when it glows.
    pub calm_from: u8,
    pub calm_to: u8,
    pub glow: u8,
    pub airy: bool,
}

/// `Props` for every number a cell can hold. Numbers with no material are solid, so a cell can
/// never be moved by mistake.
pub(crate) static TABLE: [Props; 256] = table();

const fn table() -> [Props; 256] {
    let mut out = [Props { kind: Kind::Solid, density: 255, slide: 0, roll: 0, spread: 0, fall: 0, pace: 0, drift: 0, level: 0, acts: false, calm_from: 1, calm_to: 0, glow: 0, airy: false }; 256];
    let mut at = 0;
    while at < MATERIALS.len() {
        let m = &MATERIALS[at];
        // a shade given by the brush is never changed by the step
        let glow = if m.glow == 3 { 0 } else { m.glow };
        let acts = LINES[at].1 > LINES[at].0 || glow != 0;
        let (calm_from, calm_to) = if glow != 0 { (1, 0) } else { calm(at) };
        out[at] = Props { kind: m.kind, density: m.density, slide: m.slide, roll: m.roll, spread: m.spread, fall: m.fall, pace: m.pace, drift: m.drift, level: m.level, acts, calm_from, calm_to, glow, airy: m.airy };
        at += 1;
    }
    out
}

/// The widest stretch of temperatures around room temperature at which no line of material `m`
/// can happen; empty if one can at room temperature.
const fn calm(m: usize) -> (u8, u8) {
    let (mut from, mut to) = (0i32, 255i32);
    let mut k = LINES[m].0 as usize;
    while k < LINES[m].1 as usize {
        let (above, below) = (REACTIONS[k].above as i32, REACTIONS[k].below as i32);
        if above <= ROOM as i32 && ROOM as i32 <= below {
            return (1, 0);
        }
        if below < ROOM as i32 && below >= from {
            from = below + 1;
        }
        if above > ROOM as i32 && above <= to {
            to = above - 1;
        }
        k += 1;
    }
    (from as u8, to as u8)
}

/// What the heat pass needs of a material: how it conducts, whether hot cells of it pass heat
/// upward faster (it can flow), and how it warms or cools itself.
#[derive(Clone, Copy)]
pub(crate) struct Warmth {
    pub conduct: i32,
    pub flows: bool,
    pub warms: i32,
    pub toward: i32,
}

/// `Warmth` for every number a cell can hold; numbers with no material hold no heat.
pub(crate) static WARMTH: [Warmth; 256] = warmth();

const fn warmth() -> [Warmth; 256] {
    let mut out = [Warmth { conduct: 0, flows: false, warms: 0, toward: 0 }; 256];
    let mut at = 0;
    while at < MATERIALS.len() {
        let m = &MATERIALS[at];
        let flows = matches!(m.kind, Kind::Empty | Kind::Liquid | Kind::Gas | Kind::Fire);
        out[at] = Warmth { conduct: m.conduct as i32, flows, warms: m.warms as i32, toward: m.toward as i32 };
        at += 1;
    }
    out
}

/// The heat a material stores beyond its temperature, by number.
pub(crate) static LATENT: [u8; 256] = latent();

const fn latent() -> [u8; 256] {
    let mut out = [0u8; 256];
    let mut at = 0;
    while at < MATERIALS.len() {
        out[at] = MATERIALS[at].latent;
        at += 1;
    }
    out
}

/// The widest any material looks sideways in a step, which is how far a change can reach: as far as
/// a liquid or gas spreads, or a powder that rolls looks along a slope (`ROLL_ALONG`).
pub(crate) const fn widest() -> i32 {
    let mut most = 1;
    let mut at = 0;
    while at < MATERIALS.len() {
        let m = &MATERIALS[at];
        if m.spread as i32 > most {
            most = m.spread as i32;
        }
        if m.kind as u8 == Kind::Powder as u8 && m.roll != 0 && ROLL_ALONG as i32 > most {
            most = ROLL_ALONG as i32;
        }
        at += 1;
    }
    most
}

/// The farthest up or down any rule looks from a cell: a powder looks as many cells under its side
/// as it needs open to slide, a powder that rolls looks `ROLL_ALONG - 1` down the slope ahead of it,
/// and nothing else looks farther than 2.
pub(crate) const fn deepest() -> i32 {
    let mut most = 2;
    let mut at = 0;
    while at < MATERIALS.len() {
        let m = &MATERIALS[at];
        if m.kind as u8 == Kind::Powder as u8 {
            if m.slide as i32 > most {
                most = m.slide as i32;
            }
            if m.roll != 0 && ROLL_ALONG as i32 - 1 > most {
                most = ROLL_ALONG as i32 - 1;
            }
        }
        at += 1;
    }
    most
}

/// How the page draws a material, the fourth byte of its second row in `PALETTE`: its shade picks a
/// stripe's color (pride sand).
pub const DRAW_STRIPED: u8 = 1;
/// It gives light, as bright as it is hot (fire, lava, burning wood).
pub const DRAW_LIGHT: u8 = 2;
/// It is drawn softly, spread a little into the air around it (steam, smoke).
pub const DRAW_SOFT: u8 = 4;
/// It is drawn with depth: lighter at its surface and darker the deeper below it (water).
pub const DRAW_DEEP: u8 = 8;
/// It is drawn paler the faster it is falling, as spray is (water).
pub const DRAW_SPRAY: u8 = 16;
/// Its shade is how thick it is, not how light: it is drawn fainter as its shade falls (smoke).
pub const DRAW_FADE: u8 = 32;
/// It is drawn with a sheen: a rainbow film along its top and where it lies on another liquid, and a
/// slow swirl of one through it, all moving (oil).
pub const DRAW_SHEEN: u8 = 64;
/// It is drawn molten, by its heat: white-hot to dark red, with darker streaks carried in it, and
/// as it cools a dark crust over it, thickest on top, with glowing cracks (lava).
pub const DRAW_MOLTEN: u8 = 128;

/// The colors the page draws with: 256 materials of red, green, blue and opacity, then 256 of how
/// far the shade moves red, green and blue and how the material is drawn (`DRAW_STRIPED`,
/// `DRAW_LIGHT`, `DRAW_SOFT`, `DRAW_DEEP`, `DRAW_SPRAY`, `DRAW_FADE`, added together), as two rows of a picture.
pub static PALETTE: [u8; 2048] = palette();

const fn palette() -> [u8; 2048] {
    let mut out = [0u8; 2048];
    let mut at = 0;
    while at < MATERIALS.len() {
        let m = &MATERIALS[at];
        let mut k = 0;
        while k < 4 {
            out[at * 4 + k] = m.color[k];
            if k < 3 {
                out[1024 + at * 4 + k] = m.vary[k];
            }
            k += 1;
        }
        out[1024 + at * 4 + 3] = match (m.glow, m.kind) {
            (3, _) => DRAW_STRIPED,
            _ if at == LAVA as usize => DRAW_LIGHT | DRAW_MOLTEN,
            // a flame gives light and is soft as well, so that flames near each other are one body of fire
            (1 | 2, Kind::Fire) => DRAW_LIGHT | DRAW_SOFT,
            (1 | 2, _) => DRAW_LIGHT,
            (4, _) => DRAW_SOFT | DRAW_FADE,
            // a cloud, soft and deep: lit on top and darker the more of it lies above (`DRAW_DEEP` with
            // `DRAW_SOFT` is a cloud's alone)
            _ if at == CLOUD as usize => DRAW_SOFT | DRAW_DEEP,
            // gas, thin as air, is drawn soft
            _ if at == GAS as usize => DRAW_SOFT,
            (_, Kind::Gas) => DRAW_SOFT,
            // water, the one clear liquid deep enough to show it, and the one that foams
            _ if at == WATER as usize => DRAW_DEEP | DRAW_SPRAY,
            _ if at == OIL as usize => DRAW_DEEP | DRAW_SHEEN,
            _ => 0,
        };
        at += 1;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_constant_names_the_line_it_should() {
        let named = [
            (EMPTY, "empty"),
            (SAND, "sand"),
            (WATER, "water"),
            (STONE, "stone"),
            (DIRT, "dirt"),
            (STEAM, "steam"),
            (WALL, "wall"),
            (VOID, "void"),
            (WOOD, "wood"),
            (OIL, "oil"),
            (LAVA, "lava"),
            (ICE, "ice"),
            (SMOKE, "smoke"),
            (FIRE, "fire"),
            (ACID, "acid"),
            (WET_DIRT, "wet dirt"),
            (EMBER, "ember"),
            (ASH, "ash"),
            (PRIDE, "pride sand"),
            (BURNING_OIL, "burning oil"),
            (ROCK, "rock"),
            (SNOW, "snow"),
            (SALT, "salt"),
            (BRINE, "brine"),
            (MUD, "mud"),
            (GLASS, "glass"),
            (CLOUD, "cloud"),
            (BOLT, "lightning"),
            (FLASH, "flash"),
            (FUMES, "fumes"),
            (VAPOUR, "vapour"),
            (GUNPOWDER, "gunpowder"),
            (COAL, "coal"),
            (BURNING_COAL, "burning coal"),
            (GAS, "gas"),
        ];
        for (number, name) in named {
            assert_eq!(MATERIALS[number as usize].name, name);
        }
        assert_eq!(named.len(), MATERIALS.len());
        assert_eq!(MATERIALS[EMPTY as usize].kind, Kind::Empty);
    }

    #[test]
    fn heavier_things_sink_through_lighter_ones() {
        let density = |m: u8| MATERIALS[m as usize].density;
        assert!(density(SAND) > density(WATER) && density(DIRT) > density(WATER));
        assert!(density(WATER) > density(OIL), "oil floats on water");
        assert!(density(ACID) > density(WATER) && density(LAVA) > density(ACID));
        assert!(density(WATER) > density(STEAM) && density(STEAM) > density(SMOKE) && density(SMOKE) > density(FIRE) && density(FIRE) > density(EMPTY));
        assert!(density(ASH) < density(OIL), "ash floats");
    }

    #[test]
    fn every_line_names_materials_that_exist_and_ones_of_a_material_are_together() {
        let real = |m: u8| (m as usize) < MATERIALS.len();
        for line in REACTIONS {
            assert!(real(line.a) && (real(line.b) || line.b == OPEN || line.b == ALONE));
            assert!(real(line.a_becomes) || line.a_becomes == SAME);
            assert!(real(line.b_becomes) || line.b_becomes == SAME);
            assert!(line.b != ALONE || line.b_becomes == SAME, "a change on its own has no neighbor to change");
            assert!(line.b != OPEN || line.b_becomes == SAME, "anything airy is left as it is");
            assert!(line.chance >= 1 && line.chance <= ALWAYS && line.above <= line.below);
        }
        for (m, &(start, end)) in LINES.iter().enumerate().take(MATERIALS.len()) {
            assert!(REACTIONS[start as usize..end as usize].iter().all(|line| line.a as usize == m));
            assert_eq!((end - start) as usize, REACTIONS.iter().filter(|line| line.a as usize == m).count());
        }
    }

    #[test]
    fn the_reactions_named_in_the_plan_are_lines_of_the_table() {
        let one = |a: u8, b: u8| reactions(a, b).next().map(|line| (line.a_becomes, line.b_becomes));
        assert_eq!(one(LAVA, WATER), Some((ROCK, STEAM)), "lava and water make rock and steam");
        assert_eq!(one(FIRE, WATER), Some((EMPTY, STEAM)), "water puts out fire with steam");
        assert_eq!(one(DIRT, WATER), Some((WET_DIRT, EMPTY)), "dirt and water make wet dirt");
        assert_eq!(one(WOOD, EMPTY), Some((EMBER, SAME)), "wood burns where air reaches it");
        assert_eq!(one(WOOD, ASH), Some((EMBER, SAME)), "ash lets air through");
        assert_eq!(one(WOOD, WATER), None, "water keeps air away");
        for eaten in [STONE, ROCK, WOOD, DIRT, WET_DIRT] {
            let lines: Vec<_> = reactions(ACID, eaten).map(|line| (line.a_becomes, line.b_becomes)).collect();
            assert_eq!(lines, [(SAME, FUMES), (FUMES, EMPTY)], "acid eats {eaten} into fumes, and is used up");
        }
        assert_eq!(one(ACID, SAND), None);
    }

    #[test]
    fn each_line_says_what_it_uses_and_makes() {
        let burn = reactions(LAVA, WATER).next().unwrap();
        let mut sum = [0i32; 32];
        for (m, by) in changes(burn) {
            sum[m as usize] += by;
        }
        assert_eq!((sum[LAVA as usize], sum[WATER as usize], sum[ROCK as usize], sum[STEAM as usize]), (-1, -1, 1, 1));
        let flame = reactions(EMBER, EMPTY).next().unwrap();
        let mut sum = [0i32; 32];
        for (m, by) in changes(flame) {
            sum[m as usize] += by;
        }
        assert_eq!((sum[EMBER as usize], sum[EMPTY as usize], sum[FIRE as usize]), (0, -1, 1), "a flame is made from the air");
    }

    #[test]
    fn freezing_melting_boiling_and_condensing_never_undo_each_other_at_once() {
        // a cell changed by one line must not be at a temperature where the reverse line takes it back
        for line in REACTIONS.iter().filter(|line| line.b == ALONE && line.heat == Heat::Kept) {
            let moved = LATENT[line.a_becomes as usize] as i32 - LATENT[line.a as usize] as i32;
            for t in line.above as i32..=line.below as i32 {
                let after = t - moved;
                if moved != 0 {
                    assert!((0..=255).contains(&after), "{} at {t}", MATERIALS[line.a as usize].name);
                }
                for back in reactions(line.a_becomes, ALONE).filter(|back| back.a_becomes == line.a) {
                    assert!(after < back.above as i32 || after > back.below as i32, "{} at {t} flips back", MATERIALS[line.a as usize].name);
                }
            }
        }
    }

    #[test]
    fn water_is_calm_between_freezing_and_boiling_and_what_reacts_at_room_temperature_never_is() {
        let p = TABLE[WATER as usize];
        assert_eq!((p.calm_from, p.calm_to), (13, 79));
        assert!(TABLE[ICE as usize].calm_from > TABLE[ICE as usize].calm_to, "ice melts at room temperature");
        for m in [DIRT, ACID, SMOKE, FIRE, LAVA, EMBER] {
            assert!(TABLE[m as usize].calm_from > TABLE[m as usize].calm_to, "{}", MATERIALS[m as usize].name);
        }
        // no line of any material can happen inside its calm stretch
        for line in REACTIONS {
            let p = TABLE[line.a as usize];
            assert!(p.calm_from > p.calm_to || line.below < p.calm_from || line.above > p.calm_to);
        }
    }

    #[test]
    fn numbers_with_no_material_never_move_and_hold_no_heat() {
        assert_eq!(TABLE[200].kind, Kind::Solid);
        assert_eq!(WARMTH[200].conduct, 0);
        assert_eq!(TABLE[SAND as usize].kind, Kind::Powder);
        assert!(!TABLE[STONE as usize].acts && TABLE[WATER as usize].acts && TABLE[FIRE as usize].acts);
    }

    #[test]
    fn heat_crosses_no_faster_than_the_pass_can_hold_steady() {
        // four sides at the most each, doubled upward, stay within half of a cell's heat a step
        for m in MATERIALS {
            assert!(m.conduct <= 32, "{}", m.name);
        }
        assert_eq!(WARMTH[WALL as usize].conduct, 0);
    }

    #[test]
    fn the_palette_holds_each_color_and_its_shade() {
        assert_eq!(&PALETTE[SAND as usize * 4..SAND as usize * 4 + 4], &MATERIALS[SAND as usize].color);
        assert_eq!(PALETTE[1024 + WATER as usize * 4 + 1], MATERIALS[WATER as usize].vary[1]);
        assert_eq!(PALETTE[3], 0, "empty is see-through");
    }

    #[test]
    fn pride_sand_is_sand_in_everything_but_its_shade() {
        let (sand, pride) = (&MATERIALS[SAND as usize], &MATERIALS[PRIDE as usize]);
        assert_eq!((pride.kind, pride.density, pride.slide, pride.roll, pride.fall, pride.conduct, pride.made, pride.latent, pride.airy), (sand.kind, sand.density, sand.slide, sand.roll, sand.fall, sand.conduct, sand.made, sand.latent, sand.airy));
        // neither changes by itself or is made by any line, and anything beside one sees it as it sees
        // sand: lava and lightning fuse both to glass
        assert!(REACTIONS.iter().all(|line| ![SAND, PRIDE].contains(&line.a) && ![SAND, PRIDE].contains(&line.a_becomes) && ![SAND, PRIDE].contains(&line.b_becomes)));
        for line in REACTIONS.iter().filter(|line| line.b == SAND) {
            assert!(REACTIONS.iter().any(|twin| twin.b == PRIDE && (twin.a, twin.a_becomes, twin.b_becomes, twin.chance) == (line.a, line.a_becomes, line.b_becomes, line.chance)));
        }
        for m in 0..MATERIALS.len() as u8 {
            assert_eq!(reactions(m, PRIDE).count(), reactions(m, SAND).count());
        }
        // the step never sets its shade, and the page draws it from its stripe
        let p = TABLE[PRIDE as usize];
        assert!(!p.acts && p.glow == 0);
        assert_eq!(PALETTE[1024 + PRIDE as usize * 4 + 3], DRAW_STRIPED);
        assert_eq!(PALETTE[1024 + FIRE as usize * 4 + 3], DRAW_LIGHT | DRAW_SOFT);
        assert_eq!(PALETTE[1024 + EMBER as usize * 4 + 3], DRAW_LIGHT);
        assert_eq!(PALETTE[1024 + SMOKE as usize * 4 + 3], DRAW_SOFT | DRAW_FADE);
        assert_eq!(PALETTE[1024 + STEAM as usize * 4 + 3], DRAW_SOFT);
        assert_eq!(PALETTE[1024 + SAND as usize * 4 + 3], 0);
        assert_eq!(PALETTE[1024 + WATER as usize * 4 + 3], DRAW_DEEP | DRAW_SPRAY);
    }

    #[test]
    fn smoke_reads_on_the_page_and_steam_reads_as_light_not_as_stone() {
        // a soft cell is drawn at 0.7 of its color over the page's dark ground, as cells.ts does
        // (`SOFT_SHARP`), the rest of it spread as haze; a stone is drawn whole
        let luma = |c: [u8; 4]| 0.2126 * c[0] as f64 + 0.7152 * c[1] as f64 + 0.0722 * c[2] as f64;
        let ground = luma([16, 10, 26, 255]);
        let drawn = |m: u8| {
            let c = MATERIALS[m as usize].color;
            ground + (luma(c) - ground) * c[3] as f64 / 255.0 * 0.7
        };
        assert!(drawn(SMOKE) > ground + 60.0, "smoke {:.0} on a ground of {ground:.0}", drawn(SMOKE));
        assert!(drawn(STEAM) > luma(MATERIALS[STONE as usize].color) + 30.0, "steam {:.0}, stone {:.0}", drawn(STEAM), luma(MATERIALS[STONE as usize].color));
        assert!(drawn(STEAM) > luma(MATERIALS[ROCK as usize].color) + 30.0);
    }

    /// A color as a point of OKLab, where a distance is about as large as it looks.
    fn oklab(c: [u8; 4]) -> [f64; 3] {
        let linear = |v: u8| {
            let v = v as f64 / 255.0;
            if v <= 0.04045 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) }
        };
        let (r, g, b) = (linear(c[0]), linear(c[1]), linear(c[2]));
        let l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b).cbrt();
        let m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b).cbrt();
        let s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b).cbrt();
        [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s]
    }

    #[test]
    fn every_two_materials_are_told_apart_by_their_colors() {
        // Every pair of materials drawn, but two that both give light (their shade is their heat, so
        // they are told apart by how they move and glow), at least this far apart in OKLab: stone and
        // smoke, water and stone, dirt and wood, oil and either, can never drift together again. One
        // that gives light is taken at the color it has when it is made, as hot as the brush makes it.
        const APART: f64 = 0.085;
        let drawn: Vec<u8> = (1..MATERIALS.len() as u8).filter(|&m| MATERIALS[m as usize].color[3] > 0 && MATERIALS[m as usize].glow != 3).collect();
        let lights = |m: u8| matches!(MATERIALS[m as usize].glow, 1 | 2);
        let mut closest = (f64::MAX, 0, 0);
        for (k, &a) in drawn.iter().enumerate() {
            for &b in &drawn[k + 1..] {
                // snow and steam are both white: one is a powder that falls and lies, the other a soft
                // gas that rises
                // and a cloud is drawn only as soft haze, shaded by its depth, never as grains: it is told
                // apart from the other gases by color, and from grains and solids by being haze
                // (gas, poured as a liquid, is drawn as haze too)
                let cloud_and_not_gas = |c: u8, d: u8| (c == CLOUD || c == GAS) && MATERIALS[d as usize].kind != Kind::Gas && d != GAS;
                // and vapour is all but unseen, a faint haze
                if a == VAPOUR || b == VAPOUR {
                    continue;
                }
                if (lights(a) && lights(b)) || (a.min(b), a.max(b)) == (STEAM, SNOW) || cloud_and_not_gas(a, b) || cloud_and_not_gas(b, a) {
                    continue;
                }
                let seen = |m: u8| {
                    let of = &MATERIALS[m as usize];
                    let by = if lights(m) { of.made as f64 / 255.0 - 0.5 } else { 0.0 };
                    let channel = |k: usize| (of.color[k] as f64 + by * of.vary[k] as f64).clamp(0.0, 255.0) as u8;
                    [channel(0), channel(1), channel(2), of.color[3]]
                };
                let (pa, pb) = (oklab(seen(a)), oklab(seen(b)));
                let d = ((pa[0] - pb[0]).powi(2) + (pa[1] - pb[1]).powi(2) + (pa[2] - pb[2]).powi(2)).sqrt();
                if d < closest.0 {
                    closest = (d, a, b);
                }
                assert!(d >= APART, "{} and {} are {d:.3} apart", MATERIALS[a as usize].name, MATERIALS[b as usize].name);
            }
        }
        println!("closest: {} and {}, {:.3}", MATERIALS[closest.1 as usize].name, MATERIALS[closest.2 as usize].name, closest.0);
    }

    #[test]
    fn a_change_reaches_as_far_as_water_looks() {
        assert_eq!(widest(), 12);
    }
}
