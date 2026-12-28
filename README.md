# Baithak

Khelo • Hanso • Jeeto. Twenty-one games for one phone, with 1 to 4 people. Works without internet once it is on the Home Screen.

Plain HTML, CSS and JavaScript, with no build step. Nine games are in 3D: Ludo, Bowling, Skeeball, Darts, Mini Golf, Carrom, Archery, Basketball and Battleship. They use three.js (MIT licence), kept in `vendor/`, `stage3d.js` (lights, materials, splat-mapped ground, water, smoke) and `body3d.js` (arms and hands moved by inverse kinematics). `brand.js` holds the NR Ventures logo, shown on the pages and as signs in the 3D games. `bots.js` holds the computer players: 18 games can be played against the computer at three levels, all worked out on the phone. Forehead Guess, Draw and Guess and Tongue Twisters need people. `sfx.js` plays the sounds in `sounds/`, which are mixed from CC0 recordings. `sw.js` saves the app on the phone. **Change `VERSION` in `sw.js` whenever any file changes**, or phones keep the old copy.

`tests/` holds the checks used while building. Their paths match the machine they were written on.
