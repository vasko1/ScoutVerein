/*
 * Lokale Planungshilfe für deutschsprachige Turnierbeschreibungen.
 * Das Mehrklassenmodell wird beim ersten Aufruf mit den Beispielen unten
 * trainiert. Für exakte Zahlen, Namen und Datumsangaben gelten eigene Regeln.
 */
var parsePlan = (() => {
  const clean = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[‐‑‒–—−]/g, '-');
  const examples = {
    groups: [
      'Vorrunde und Endrunde', 'Gruppenphase und K.-o.-Runde', 'erst Gruppen dann Finale',
      'zwei Gruppen mit je vier Teams', 'vier Gruppen', 'in acht Gruppen einteilen',
      'Gruppen', 'Gruppenmodus', 'Gruppenspiele', 'Gruppenphase', 'Gruppensystem',
      'Gruppen und danach Halbfinale', 'Gruppen und K.O.', 'Teams auf Gruppen aufteilen',
      'Gruppen dann KO', 'Gruppen mit KO Runde', 'Vorrunde mit anschließender K.o. Phase',
      'aus jeder Gruppe kommen zwei weiter', 'zwei Gruppen mit Finalrunde',
      'die besten jeder Gruppe qualifizieren sich', 'mit Vorrunde und Finale', 'mit Vorrunde',
      'Gruppensieger spielen um den Pokal', 'Pools mit Playoffs', 'Gruppen plus Playoffs',
      'je zwei Mannschaften kommen ins Halbfinale', 'zuerst in den Gruppen jeder gegen jeden dann KO',
      'jede Mannschaft mindestens drei Spiele dann Finale', 'Grupen und k.o.', 'Gruppen mit anschließender K.-o.-Phase',
      'Vorrunde danach KO System', 'Vorrundengruppen und Endspiel', 'Gruppen danach Viertelfinale',
      'Gruppenphase + K.O.', 'Gruppen + K.o.', '2 Gruppen, jeder gegen jeden dann Finale', 'zwei Gruppen danach die Besten gegeneinander', 'Gruppenspiele und anschließend die Gewinner im K.o.'
    ],
    group: [
      'Gruppen ohne Finale', 'mehrere Gruppen ohne Endrunde', 'nur Gruppenspiele',
      'Gruppensieger ohne K.o.', 'zwei Gruppen und dann ist Schluss', 'Gruppen und Tabellen entscheiden',
      'Jeder gegen jeden innerhalb jeder Gruppe ohne Finalrunde', 'vier Gruppen nur mit Gruppenspielen',
      'mehrere Gruppen ohne Ausscheidung', 'Gruppenmodus ohne Playoffs', 'Vorrunde ohne anschließende Endrunde'
    ],
    split: [
      'Gewinner- und Verlierergruppe', 'Gewinnergruppe und Verlierergruppe',
      'nach der Vorrunde in Gewinner- und Verlierergruppe', 'Gewinner Verlierer Gruppen',
      'die besten in die Siegergruppe und die anderen in die Verlierergruppe',
      'Siegergruppe Verlierergruppe', 'zwei Vorrundengruppen danach Aufteilung in Gewinner und Verlierer',
      'Gewinner- und Verliererrunde nach der Gruppenphase', 'Top Teams in die Gewinnergruppe',
      'Gewinner Verlierer Gruppe ohne K.o.', 'Aufstieg und Abstieg zwischen Gruppen'
    ],
    league: [
      'Liga', 'Ligamodus', 'Liga Modus', 'als Liga', 'Meisterschaft', 'Tabelle', 'Punktesystem',
      'jeder gegen jeden', 'alle gegen alle', 'jeder spielt gegen jeden',
      'jeder gegen jeden einmal', 'jede Mannschaft spielt gegen jede andere',
      'alle Teams sollen einmal gegeneinander spielen', 'alle sollen sich begegnen',
      'eine große Tabelle ohne Finale', 'jeder gegen alle', 'Rundenturnier',
      'Round Robin', 'ohne K.o.-Runde', 'ohne Ausscheiden', 'jeder gegeb jeden', 'niemand scheidet aus',
      'ohne Finalrunde', 'ohne Endrunde', 'nur Tabelle', 'eine Liga mit acht Teams',
      'wer die meisten Punkte hat gewinnt', 'Sieger nach Punkten', 'Tabelle entscheidet',
      'einmal alle gegeneinander', 'jeder hat gleich viele Spiele', 'einfache Runde alle Teams',
      'jeder gg jeden', 'alle gegen jeden', 'Ligabetrieb', 'Liga statt KO',
      'nach Punkten ohne Playoffs', 'keine K.O. Phase', 'alle spielen miteinander'
    ],
    ko: [
      'KO', 'K.O.', 'K.-o.-Runde', 'direktes KO', 'reines k.o. System',
      'ohne Gruppenphase', 'ohne Gruppen direkt K.O.', 'direkt K.-o. ohne Vorrunde',
      'nur Finalrunde', 'K.O. Turnier', 'direkt ab Halbfinale', 'sofort Viertelfinale',
      'mit Achtelfinale starten', 'K.o. Modus', 'ohne Vorrunde', 'Knockout', 'Single Elimination',
      'nur Ausscheidungsspiele', 'direkte Ausscheidung', 'Verlierer scheidet aus',
      'wer verliert ist raus', 'der Sieger kommt weiter', 'nur der Gewinner bleibt im Turnier',
      'einfacher Turnierbaum', 'direkt im Pokalmodus', 'Ausscheidungssystem', 'K.o.-Baum',
      'so wenig Spiele wie möglich', 'wir wollen so wenige Spiele wie möglich',
      'minimal viele Spiele', 'ganz schnell einen Sieger', 'schnell Sieger', 'schnell einen Sieger ermitteln', 'kurz und direkt zum Sieger', 'wenig Zeit nur der Sieger kommt weiter',
      'direkt ins Finale', 'ab dem Viertelfinale', 'Verlierer fliegen raus',
      'keine Gruppen', 'statt Gruppenphase sofort K.o.', 'Viertelfinale Halbfinale Finale', 'wenige Spiele', 'bei einer Niederlage bist du draußen'
    ],
    none: [
      'Fußballturnier', 'Turnier mit acht Teams', 'Mannschaften spielen auf zwei Feldern',
      'mit Spielern', 'Fußball', 'ein Turnier', 'ein Turnier ab zehn Uhr',
      'erstelle mir einen Spielplan', 'erstelle ein Turnier mit zehn Teams',
      'einfaches Turnier', 'alle Mannschaften', 'zwei Teams', 'Spiele je zwölf Minuten',
      'mit einer Pause', 'ausgeglichen', 'vier Mannschaften', 'drei Spiele',
      'wir spielen in Wien', 'neues Turnier', 'wer hat gewonnen', 'wie geht das',
      'eine Gruppe von Freunden', 'Kampf um den Titel', 'Uhr', 'Schnell', 'Verlierer', 'wenig', 'Finale', 'in der Halle', 'keine', 'Spiel', 'jeder',
      'alle', 'Anstoß', 'Uhr', 'Spiele', 'spielen', 'Mannschaft', 'mit', 'und',
      'Hallenpokal', 'den Pokal gewinnen', 'Sommercup', 'Stadtmeister', 'FC Sieger',
      'alle auf einem Platz', 'das Turnier soll schnell geplant sein', 'ein Feld',
      'wie viele Mannschaften können spielen', 'nächstes Wochenende', 'am Samstag'
    ]
  };
  const labels = Object.keys(examples);
  // Termine und allgemeine Turnierwörter tragen zur Formatwahl wenig bei.
  const ignored = new Set(('ab um bis von am in im mit auf bei an und oder fuer je jeweils um zu zum' +
    ' aus wie bitte erstelle mach organisiere plan plane mir ich du moechte brauche soll koennen wir' +
    ' uhr start beginn spielbeginn anpfiff ab anstoss spielzeit dauer spieldauer wechselpause wechselzeit pause minuten minute min' +
    ' teams team mannschaft mannschaften teilnehmer sport spielplatz feld feldern felder spielfelder spielfeldern platz plaetze plaetzen' +
    ' fussballturnier fussball handball basketball volleyball futsal turnier spielplan erstell pro').split(' '));
  const words = s => clean(s).replace(/\bk[.\s-]*o\b[.-]*/g, ' ko ')
    .replace(/\bko(?=runde|system|spiel|modus|turnier|phase|baum)/g, 'ko ')
    .replace(/[^a-z]+/g, ' ').trim().split(/ +/).filter(w => w.length > 1 && !ignored.has(w) && !numbers.has(w));
  function features(s) {
    const terms = new Map(), tokens = words(s);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i], bounded = '^' + t + '$';
      terms.set('+' + t, 2.4);
      if (i) terms.set(tokens[i - 1] + ' ' + t, 2.5);
      for (let k = 3; k <= 4; k++)
        for (let j = 0; j + k <= bounded.length; j++)
          terms.set(bounded.slice(j, j + k), 1);
    }
    return terms;
  }

  // Sparse Softmax-Regression mit L2-normalisierten Zeichen- und Wortmerkmalen.
  function train() {
    const weights = new Map(), samples = [];
    function vector(s, training) {
      let sum = 0;
      const v = [];
      for (const [key,x] of features(s)) {
        if (training && !weights.has(key)) weights.set(key, new Float64Array(labels.length));
        if (!weights.has(key)) continue;
        sum += x*x;
        v.push([weights.get(key), x]);
      }
      for (const t of v) t[1] /= Math.sqrt(sum);
      return v;
    }
    function scores(v) {
      const z = new Float64Array(labels.length);
      for (const [w,x] of v) for (let j = 0; j < z.length; j++) z[j] += w[j]*x;
      const max = Math.max(...z);
      const e = z.map(x => Math.exp(x - max));
      const total = e.reduce((x,y) => x + y, 0);
      return e.map(x => x / total);
    }
    labels.forEach((name, i) => examples[name].forEach(s => samples.push([vector(s, true), i])));
    for (let epoch = 0; epoch < 20; epoch++) {
      const rate = 0.9 / (1 + epoch * 0.06);
      for (let k = 0; k < samples.length; k++) {
        const [v, target] = samples[(k + epoch * 17) % samples.length];
        const p = scores(v);
        for (const [w,x] of v) for (let i = 0; i < p.length; i++)
          w[i] += rate * x * ((target === i ? 1 : 0) - p[i]);
      }
    }
    return text => {
      // Ein einzelnes Füllwort oder unbekannte Eigennamen sind keine Spielidee.
      const content = words(text).filter(w => !/^(?:ein|bitte|zuerst|danach|anschliessend|dann|spaeter|alle|jeder|jedes|jede|spiel|spiele|spielen|spielt|ohne|keine?|kurz|nur|so|den|dieses|der|das|schnell|erstellen|viele|wenig)$/.test(w));
      if (!content.some(w => weights.has('+' + w) ||
          [...features(w).keys()].filter(k => weights.has(k)).length >= Math.max(4,w.length - 1))) return;
      const v = vector(text, false);
      if (v.length < 3) return;
      const p = scores(v), [first, second] = [...p].sort((a,b) => b-a);
      const mode = labels[p.indexOf(first)];
      if (mode !== 'none' && first >= 0.53 && first - second >= 0.18) return mode;
    };
  }
  let infer;
  const nums = ['null','eins','zwei','drei','vier','fuenf','sechs','sieben','acht','neun','zehn','elf','zwoelf','dreizehn','vierzehn','fuenfzehn','sechzehn','siebzehn','achtzehn','neunzehn'];
  const numbers = new Map(nums.map((n,i) => [n,i]));
  for (const n of ['ein','eine','einem','einen','einer','eines']) numbers.set(n,1);
  for (const [i,n] of ['zwanzig','dreissig','vierzig','fuenfzig','sechzig','siebzig','achtzig','neunzig'].entries()) {
    numbers.set(n, (i+2)*10);
    for (let j=1; j<=9; j++) numbers.set((j===1?'ein':nums[j])+'und'+n,(i+2)*10+j);
  }
  for (const [a,b] of [['zwo',2],['funf',5],['zwolf',12],['funfzehn',15]]) numbers.set(a,b);
  const digits = s => s.replace(/[a-z]+/g, word => numbers.has(word) ? String(numbers.get(word)) : word);
  const pad = n => String(n).padStart(2,'0');
  function dateFrom(text) {
    const now = new Date();
    const iso = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
    function checked(y,m,d) {
      y = y ? +y + (+y < 100 ? 2000 : 0) : now.getFullYear();
      const test = new Date(y,+m-1,+d);
      if (test.getFullYear()===y && test.getMonth()===+m-1 && test.getDate()===+d) return iso(test);
    }
    let r = text.match(/\b(20\d\d)-(\d\d?)-(\d\d?)\b/);
    if (r) return checked(r[1], r[2], r[3]);
    r = text.match(/\b(\d{1,2})[./](\d{1,2})[./](?:(\d{4}|\d{2})\b)?/);
    if (r) return checked(r[3], r[2], r[1]);
    const months = 'januar februar maerz april mai juni juli august september oktober november dezember'.split(' ');
    const normalized = text.replace(/jaenner/g,'januar').replace(/marz/g,'maerz');
    r = normalized.match(new RegExp('\\b(\\d{1,2})\\.?\\s*('+months.join('|')+')(?:\\s+(20\\d{2}))?\\b'));
    if (r) return checked(r[3], months.indexOf(r[2])+1, r[1]);
    r = text.match(/\b(heute|morgen|uebermorgen)\b/);
    if (r) {
      now.setDate(now.getDate() + ['heute','morgen','uebermorgen'].indexOf(r[1]));
      return iso(now);
    }
    const weekdays = 'sonntag montag dienstag mittwoch donnerstag freitag samstag'.split(' ');
    const weekday = weekdays.findIndex(day => text.includes(day));
    if (weekday >= 0) {
      now.setDate(now.getDate() + ((weekday + 7 - now.getDay()) % 7 || 7));
      return iso(now);
    }
  }
  function timeFrom(text) {
    const s = text.replace(/\b\d{1,2}[./]\d{1,2}[./](?:\d{4}|\d{2})?/g, ' ');
    const r = s.match(/\b(?:ab|um|von|beginn(?:t)?|beginnend|start(?:et|zeit)?|anstoss|spielbeginn|turnierbeginn)\s*(?:ist|um|ab|:)?\s*(\d{1,2})(?:[:.](\d\d))?(?!\d|\s*(?:min|platz|plaetz|teams?|mannschaften|spielen|felder|gruppen|stunden))/)
      || s.match(/\b(\d{1,2})(?:[:.](\d\d))?\s*(?:uhr|h)\b/) || s.match(/\b(\d{1,2}):(\d\d)\b/);
    if (r && +r[1] < 24 && +(r[2]||0) < 60) return pad(+r[1])+':'+pad(+(r[2]||0));
  }
  function teamList(raw) {
    const match = raw.match(/(?:^|\b)(?:teams?|mannschaften|vereine|teilnehmer|teamnamen|teilnehmerfeld)\s*(?:sind|[=:])\s*([^.!?]*?(?:\d\.\s*FC[^.!?]*)*)(?=[.!?]|$)/i);
    if (!match) return;
    const teams = [];
    for (let item of match[1].split(/\s*(?:[,;\n|]|\s+und\s+|\s+&\s+)\s*/i)) {
      item = item.replace(/^[-*•]\s*/, '').trim();
      if (!item) continue;
      if (/^(?:\d+\s*(?:min|pl|feld|grupp|uhr)|\d+:|ab\s+\d|um\s+\d|start\b|beginn\b|dauer\b|spielzeit\b|spiel\w+\s*[:=]|k\.?-?o\.?\b|jeder gegen|gruppenphase|liga\b|pause\b|auf\s+\d)/i.test(item)) break;
      teams.push(item);
    }
    if (teams.length >= 2) {
      const first = match.index + match[0].length - match[1].length;
      const last = teams[teams.length - 1];
      return { names: teams, text: raw.slice(0, first)+' '+raw.slice(first + match[1].lastIndexOf(last) + last.length) };
    }
  }
  function parsePlan(text) {
    const raw = String(text || '').replace(/[\r\t]/g,' ').slice(0,6000).trim();
    if (!raw) return {};
    const plan = {}, set = (key,v) => { if (v !== undefined && v !== null && v !== '') plan[key] = v; };
    const listed = teamList(raw);
    if (listed) set('teams', listed.names);
    const body = listed ? listed.text : raw;
    const plain = clean(body).replace(/\s+/g,' '), s = digits(plain);
    const numberFor = noun => {
      const r = s.match(new RegExp('(?:^|[^a-z0-9])([0-9]{1,3})\\s*[- ]?\\s*(?:'+noun+')\\b'))
             || s.match(new RegExp('\\b(?:'+noun+')\\s*[:=]\\s*(\\d{1,3})\\b'));
      if (r) return +r[1];
    };
    set('count', numberFor('teams?|teems?|temas|mann?schaf+t(?:en)?|manschafen|mannschaten|vereine?|teilnehmer(?:innen|n)?|spieler(?:innen|n)?|doppeln?'));
    set('groups', numberFor('gruppen?|grupen?|pools?|vorrundengruppen?'));
    set('fields', numberFor('(?:spiel|klein|gross|fussball)?(?:feld(?:ern?)?|pla?e?tz(?:en?)?)|pitches|courts?|hallen?'));
    if (!plan.count && plan.teams) plan.count = plan.teams.length;
    const perGroup = s.match(/\b(\d+)\s*(?:grupp?en|pools)\s+(?:mit\s+)?(?:zu|a|à|je|jeweils|jeweils mit)\s*(\d+)\b/);
    if (perGroup && (!plan.count || plan.count===+perGroup[2])) plan.count=+perGroup[1]*+perGroup[2];
    const pauseWord = '(?:(?:wechsel|umbau|wechselpausen|spiel|trink|zwischen)?pausen?|wechselzeit|wechsel|puffer|unterbrechung)';
    const mins = '(?:min(?:ut(?:e[n]?)?)?\\.?|[\'′])';
    const pauseAfter = new RegExp('(?:^|[^a-z0-9])(\\d{1,3})\\s*[- ]?\\s*'+mins+'\\s*[- ]?\\s*'+pauseWord+'\\b','g');
    const pauseBefore = new RegExp('\\b'+pauseWord+'\\s*(?:(?:von|dauert|je|à|:|=)\\s*)?(\\d{1,3})\\s*(?:'+mins+')?','g');
    const timing = s.replace(pauseAfter,(_, n)=>{set('pause', +n); return ' ';})
                    .replace(pauseBefore,(_, n)=>{set('pause', +n); return ' ';});
    if (/\b(?:ohne|keine?)\s+(?:wechsel)?pause/.test(s)) plan.pause = 0;
    const duration = timing.match(new RegExp('(?:^|[^a-z0-9])(\\d{1,3})\\s*[- ]?\\s*'+mins+'(?![a-z])')) || timing.match(/\b(?:spiel(?:dauer|zeit)|dauer|spieldaue?r|matchdauer|matchzeit|je spiel|pro spiel)\s*(?:je|von|à|:|=|betr[aä]egt)?\s*(\d{1,3})\b/);
    if (duration) plan.duration = +duration[1];
    set('date', dateFrom(plain));
    set('time', timeFrom(s));
    if (/futsal/.test(s)) plan.sport='Futsal';
    else if (/fuss?bal+l?|soccer|football|kicken|kleinfeld|hallenkick/.test(s)) plan.sport='Fußball';
    else if (/handbal+/.test(s)) plan.sport='Handball';
    else if (/basketbal+|baskteball|streetball|basket ball/.test(s)) plan.sport='Basketball';
    else if (/vol+eybal+|volley ball/.test(s)) plan.sport='Volleyball';
    else if (/tennis|schach|badminton|hockey|e-?sport|darts?|boule|padel|sonstiges/.test(s)) plan.sport='Sonstiges';
    const title = body.match(/[„“»«"]([^„“”»«"\n]{2,70})[“”«»"]/)
      || body.match(/\b(?:(?:name|titel|turniername)\s*[:=]\s*|(?:namens|heißt|nenne es)\s+)(.+?)(?=\s+(?:mit|für|am|ab|um|in|auf|im|vom)\s|[,.;!\n]|$)/i)
      || body.match(/^(?:(?:bitte\s+)?(?:erstelle|plane|mach|organisiere|erstell)(?:\s+mir)?\s+(?:(?:einen?|den|das|mein(?:en)?)\s+)?)?([\p{L}\d-]+(?:\s+[\p{L}\d-]+){0,3}?(?:cup|pokal|meisterschaft|\s+cup|\s+pokal)(?:\s+20\d{2})?)(?=\s|[,.:;!?]|$)/iu);
    if (title && title[1].length > 1) set('name',title[1].trim());
    const location = body.match(/(?:^|\b)(?:(?:ort|spielort|austragungsort|adresse)\s*[:=]\s*|(?:in der|in|im|beim|am|auf dem)\s+)(?!\d|der\b|einer?\b|einem\b|(?:zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)\b|(?:sonn|mon|diens|mittwoch|donners|frei|sams)tag\b|(?:grupp?en(?:phase|modus)?|liga(?:modus)?|ko(?:modus|phase|runde|system)?|k\.?(?:-?o\.?)?|turnierbaum|finale|viertelfinale|halbfinale|achtelfinale|pokalmodus|tabellen|maximal|sommer|winter|herbst|frühjahr|morgen|wochenende|samstag|mittwoch|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)\b)([\p{L}][\p{L}\d .’'ß-]*?)(?=\s+(?:mit|für|am|ab|um|auf|zu|von|start|beginn|je|und|jeder|im|in|spieldauer|anpfiff|soll|spielen|geplant|planen|ausrichten|veranstalten|organisieren|\d+\s+(?:teams?|mannschaften|plätze|felder|minuten))\b|[,;!?:\n]|\.(?:\s|$)|$)/iu);
    if (location && location[1].length < 75) set('place',location[1].trim());
    if (!infer) infer = train();
    let context = plain.replace(/^(?:bitte\s+)?(?:erstelle?|plane?|organisiere|mach)(?:\s+mir)?(?:\s+(?:den|einen?|das))?\b/, ' ');
    for (const field of [plan.name, plan.place]) if (field) context = context.replace(clean(field), ' ');
    context = context.replace(/\b(?:ohne|keine?)\s+(?:wechsel)?pause[n]?\b/g, ' ').replace(/\b\d+\s*(?:teams?|mannschaften|spiel(?:felder|plaetze)|plaetze?|felder?|min(?:uten?)?|uhr)\b/g, ' ');
    let mode;
    if (/(?:gewinner|sieger).*(?:verlierer)(?:gruppe)?|(?:verlierer).*(?:gewinner|sieger)(?:gruppe)?/.test(context)) mode='split';
    else if (/(?:grupp\w*|vorrunde).*(?:ohne (?:final|end|playoffs?)|nur (?:gruppen|tabell))|(?:ohne (?:final|end|playoffs?)).*(?:grupp\w*|vorrunde)/.test(context)) mode='group';
    else if (/(?:jeder gegen jeden|alle gegen alle|jeder spielt gegen jeden)/.test(context)&&!/(?:final\w*|k\.? ?o\.)/.test(context)) mode='league';
    else mode=infer(context);
    set('mode',mode||(plan.groups>1?'groups':undefined));
    return plan;
  }
  return parsePlan;
})();
