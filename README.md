# roottalk

A calm English speaking practice page. Roll a topic, speak, and a bare hill slowly grows into a forest.

Plain HTML, CSS and JavaScript: no login, no server, no API key. Speech uses the browser's own speech recognition;
progress is kept in your browser.

- `index.html`: the page
- `js/hill.js`: draws the hill and the plants (WebGL)
- `js/roll.js`, `js/topics.js`, `js/questions.js`: the topic roll
- `js/listen.js`: listening (speech recognition, with a voice-level backup)
- `js/forest.js`: growing, drying and saving the forest
- `assets/`: the two pictures and the plant masks made from them

Add `#sim` to the address to try it with pretend speech, or `#test` for the growth slider.

Live test copy: https://bruno-jav.github.io/roottalk/
