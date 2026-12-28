# Baithak

Nineteen games for 2 or 4 friends sharing one phone. Works without internet once it is on the Home Screen.

Plain HTML, CSS and JavaScript, with no build step. Bowling and Darts use three.js (MIT licence), kept in `vendor/`, and `stage3d.js`. `sw.js` saves the app on the phone. **Change `VERSION` in `sw.js` whenever any file changes**, or phones keep the old copy.

`tests/` holds the checks used while building. Their paths match the machine they were written on.
