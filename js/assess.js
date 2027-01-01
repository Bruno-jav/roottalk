// A gentle look at one talk: fluency, word choice and grammar.
// Everything is worked out here in the page from the words heard and the pauses timed; nothing is sent anywhere.
// Speech engines write no punctuation and tend to tidy grammar, so the grammar check only catches common slips.
{
  const FILLERS = ['um', 'uh', 'er', 'erm', 'ah', 'hmm', 'you know', 'i mean', 'basically', 'actually', 'kind of', 'sort of'];
  // everyday words that say little, with richer ones to try
  const PLAIN = {
    very: 'really, truly, extremely', good: 'great, helpful, lovely, solid', nice: 'pleasant, kind, charming',
    bad: 'awful, poor, harmful', thing: 'a more exact word for what you mean', things: 'a more exact word for what you mean',
    stuff: 'a more exact word for what you mean', big: 'huge, large, major', really: 'truly, deeply', lot: 'many, plenty of, a great deal',
    like: 'such as, for example', get: 'become, receive, reach', got: 'became, received, reached', happy: 'glad, delighted, proud',
    interesting: 'fascinating, surprising, unusual', beautiful: 'stunning, peaceful, striking', important: 'key, vital, essential'
  };
  // common, short words that don't count towards variety
  const COMMON = new Set(('a an the and or but so if of to in on at by for with from as is am are was were be been being it its this that these those ' +
    'i me my we our you your he him his she her they them their there here what which who when where why how not no yes do does did have has had ' +
    'will would can could should just then than also all some any one about up out into over more most very').split(' '));

  // [pattern, what it should be] for slips a speech engine still writes down
  const SLIPS = [
    [/\b(he|she|it) (don't|dont)\b/, (m) => `${m[1]} doesn't`],
    [/\b(he|she|it) (have)\b/, (m) => `${m[1]} has`],
    [/\b(i|you|we|they) (has)\b/, (m) => `${m[1]} have`],
    [/\b(he|she|it) (were)\b/, (m) => `${m[1]} was`],
    [/\b(we|they|you) (was)\b/, (m) => `${m[1]} were`],
    [/\bi (is|are)\b/, () => 'I am'],
    [/\b(he|she|it) are\b/, (m) => `${m[1]} is`],
    [/\b(they|we) is\b/, (m) => `${m[1]} are`],
    [/\bpeople is\b/, () => 'people are'],
    [/\bthere is (many|lots|a lot of|so many|two|three|some) \w+s\b/, (m) => `there are ${m[1]} ...`],
    [/\bmore (better|worse|bigger|smaller|easier|harder)\b/, (m) => m[1]],
    [/\bmost (best|worst)\b/, (m) => m[1]],
    [/\bdid(n't| not)? (went|saw|came|ate|took|gave|wrote|made)\b/, (m) => `did${m[1] || ''} ${({ went: 'go', saw: 'see', came: 'come', ate: 'eat', took: 'take', gave: 'give', wrote: 'write', made: 'make' })[m[2]]}`],
    [/\b(informations|advices|furnitures|equipments|homeworks|knowledges)\b/, (m) => m[1].slice(0, -1)],
    [/\b(childs|mans|womans|peoples|foots|tooths)\b/, (m) => ({ childs: 'children', mans: 'men', womans: 'women', peoples: 'people', foots: 'feet', tooths: 'teeth' })[m[1]]],
    [/\ba (?!one\b|once\b|eu|uni|use)((?:[aeio]|hour|honest|umbrella|ugly|unusual|under)\w*)\b/, (m) => `an ${m[1]}`],
    [/\b(\w+) \1\b/, (m) => m[1]]
  ];

  const levelOf = (score) => score >= 2 ? 'Good' : score >= 1 ? 'Getting there' : 'Keep practising';

  function review({ text, spoke, pauses = [], mode }) {
    const words = (text || '').toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
    const n = words.length;
    const mins = Math.max(spoke, 1) / 60;
    const out = [];

    // Fluency: pace, long pauses, fillers
    const longPauses = pauses.filter(p => p >= 3).length;
    const joined = ' ' + words.join(' ') + ' ';
    let fillers = 0;
    FILLERS.forEach(f => { fillers += (joined.match(new RegExp(' ' + f + ' ', 'g')) || []).length; });
    if (mode === 'level' || n < 8) {
      let s = 2;
      if (longPauses > Math.max(1, spoke / 40)) s--;
      out.push({ area: 'Fluency', level: levelOf(s), note: longPauses ? `You paused for 3 seconds or more ${longPauses} time${longPauses > 1 ? 's' : ''}. When you need time, try a linking phrase like "what I mean is" and keep going.` : 'You kept talking without long stops. Nice and steady.' });
    } else {
      const wpm = Math.round(n / mins);
      let s = 2, tip;
      if (wpm < 80) { s = 1; tip = `About ${wpm} words a minute, a little slow. Try saying whole ideas in one breath.`; }
      else if (wpm > 175) { s = 1; tip = `About ${wpm} words a minute, quite fast. Slow down a touch so every word lands.`; }
      else tip = `About ${wpm} words a minute, a comfortable pace.`;
      if (longPauses > Math.max(1, spoke / 40)) { s--; tip += ` You stopped for 3 seconds or more ${longPauses} times; a linking phrase like "what I mean is" helps you keep going.`; }
      if (fillers > Math.max(2, n / 40)) { s--; tip += ` You used filler words like "um" or "you know" ${fillers} times.`; }
      out.push({ area: 'Fluency', level: levelOf(Math.max(0, s)), note: tip });
    }

    if (mode === 'level' || n < 8) {
      out.push({ area: 'Word choice', level: '', note: 'Not enough words were heard to look at word choice this time.' });
      out.push({ area: 'Grammar', level: '', note: 'Not enough words were heard to check grammar this time.' });
      return out;
    }

    // Word choice: variety (in windows of 50 words, so long talks aren't marked down), longer words, overused plain words
    const W = Math.min(50, n);
    let ratio = 0, k = 0;
    for (let i = 0; i + W <= n; i += Math.max(1, Math.floor(W / 2))) { ratio += new Set(words.slice(i, i + W)).size / W; k++; }
    ratio = k ? ratio / k : new Set(words).size / n;
    const rich = words.filter(w => w.length >= 7 && !COMMON.has(w)).length / n;
    const counts = {};
    words.forEach(w => { if (PLAIN[w]) counts[w] = (counts[w] || 0) + 1; });
    const over = Object.entries(counts).filter(([w, c]) => c >= 3 && c / n > 0.02).sort((a, b) => b[1] - a[1])[0];
    let ws = (ratio > 0.62 ? 1 : 0) + (rich > 0.07 ? 1 : 0);
    let wnote = ratio > 0.62 ? 'You used a good range of different words.' : 'You repeated some words quite a lot.';
    if (over) { ws = Math.min(ws, 1); wnote += ` You said "${over[0]}" ${over[1]} times; you could try ${PLAIN[over[0]]}.`; }
    else if (rich <= 0.07) wnote += ' Try adding a few more exact or descriptive words.';
    out.push({ area: 'Word choice', level: levelOf(ws), note: wnote });

    // Grammar: common slips only
    const found = [];
    const line = words.join(' ');
    SLIPS.forEach(([re, fix]) => {
      const m = line.match(re);
      if (m && found.length < 2 && !(re.source.startsWith('\\b(\\w+) \\1') && ['had', 'that', 'is', 'very', 'so', 'bye'].includes(m[1]))) found.push(`"${m[0]}" → "${fix(m)}"`);
    });
    out.push({
      area: 'Grammar', level: found.length ? 'Check these' : 'Good',
      note: found.length ? `Possible slip${found.length > 1 ? 's' : ''}: ${found.join(', ')}.` : 'No common slips heard. This is a quick check, so it won\'t catch everything.'
    });
    return out;
  }

  window.Assess = { review };
}
