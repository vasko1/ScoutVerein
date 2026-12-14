// Original badges with no external assets or per-instance SVG IDs.
function crest(i) {
  const white = '#fff';
  const p = (d, color = white) => '<path fill="' + color + '" d="' + d + '"/>';
  const mirror = s => s + '<g transform="translate(72 0) scale(-1 1)">' + s + '</g>';
  const disk = (r,c) => '<circle cx="36" cy="40" r="' + r + '" fill="' + c + '"/>';
  const star = (x,y,s,color=white) => '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
    p('M0-10 2.7-3.3 9.6-3 4.2 1.6 6 8.5 0 4.5-6 8.5-4.2 1.6-9.6-3-2.7-3.3Z',color) + '</g>';
  let mark;
  switch (Number(i)) {
    case 0: {
      const red='#e81d37', shade='#a80628';
      mark =
        p('M36 1Q50 7 70 7V33Q70 63 36 79Q2 63 2 33V7Q22 7 36 1Z',shade) +
        p('M36 4Q51 10 67 10V33Q67 61 36 76Q5 61 5 33V10Q21 10 36 4Z') +
        p('M36 6Q49 11 65 12V33Q65 60 36 74Q7 60 7 33V12Q23 11 36 6Z',red) +
        p('M36 6Q49 11 65 12V33Q65 60 36 74Z','#ca0b2f') +
        p('M36 13 47 17Q58 13 57 23L55 28 61 39 55 37 56 50 50 46 50 55 46 53 46 58 36 67 26 58 26 53 22 55 22 46 16 50 17 37 11 39 17 28 15 23Q14 13 25 17Z') +
        mirror(
          p('M19 20 25 21 20 26ZM29 20 22 30 25 30 23 35 28 36 26 42 21 45 21 37 18 38 21 29Z',shade) +
          p('M25 28 33 31 33.5 37 31 34 29 34Z',shade) +
          p('M27 44Q31 39 36.2 41V46Q31 50 29 46L27 49 24 47Z',shade)
        ) +
        p('M30 39 36 38 42 39 36 44Z',shade) +
        p('M28 44 31 41 36 44 41 41 44 44 41 46 36 45 31 46Z') +
        p('M29 49 36 47 43 49 36 59Z',shade);
      break;
    }
    case 1: {
      const blue='#1459db', dark='#062f95';
      mark = disk(35,dark) + disk(32.4,white) + disk(30.3,blue) +
        p('M9 49Q41 44 62 32L52 47 62 43Q57 65 36 70Q17 67 9 49Z',dark) +
        star(26,18,.36) + star(36,15,.43) + star(46,18,.36) +
        p('M10 40Q11 35 17 33L21 28Q29 19 47 25L60 23 54 30 63 30 52 38 59 38 46 46 53 46 36 60 37 51 24 57 29 48 19 51 27 41 19 40 14 44 14 40Z') +
        p('M15 36Q21 32 27 37L24 40 36 35 30 42 42 37 30 46 35 45 22 51 27 43 21 45 24 41 15 39Z',blue) +
        p('M21 31 27 31 42 27 33 33 28 35Z',dark) +
        p('M26 32H31L29 33.6Z') +
        p('M55 32 43 35 48 31ZM54 40 39 46 45 40Z',blue);
      break;
    }
    case 2: {
      const purple='#642abb', dark='#351172';
      mark =
        p('M2 12Q36 -7 70 12V43L62 60 36 78 10 60 2 43Z',dark) +
        p('M5 14Q36 -3 67 14V42L59 58 36 74 13 58 5 42Z') +
        p('M7 15Q36 0 65 15V42L57 56 36 71 15 56 7 42Z',purple) +
        p('M7 42 25 27 32 32 42 21 65 41 57 56 36 71 15 56Z',dark) +
        p('M8 43 24 25 29 31 39 18 54 35 58 32 64 42 59 49 52 40 48 44 39 29 22 52 26 42 21 44 24 34 12 50Z') +
        p('M39 32 50 53 40 48 36 56 32 48 26 56Z','#bc9bf6') +
        p('M19 56Q36 62 53 56L36 68Z',purple) +
        star(36,62,.43) + star(19,21,.36) + star(53,21,.36);
      break;
    }
    case 3: {
      const orange='#ff8519', black='#221b1d';
      mark = disk(35,black) + disk(32,orange) + disk(29.6,black) +
        p('M36 16 48 20Q61 11 60 25L56 32 61 40 57 40 58 47 46 54 41 62 31 62 26 54 14 47 15 40 11 40 16 32 12 25Q11 11 24 20Z',orange) +
        mirror(
          p('M16 21 22 23 18 28ZM20 28 30 34 33 42 30 39 25 38ZM14 34 23 39 17 38ZM16 41 25 43 18 46Z',black) +
          p('M24 33 30 36 27 36Z') +
          p('M24 42 32 39 36.2 44V48L31 52 27 50 22 47 26 46Z')
        ) +
        p('M25 19 34 23 36 16 38 23 47 19 40 26 45 26 36 35 27 26 32 26Z',black) +
        p('M30 42 36 41 42 42 37 47 42 49 47 47 42 54 36 59 30 54 25 47 30 49 35 47Z',black) +
        p('M30 51 36 49 42 51 36 55Z');
      break;
    }
    case 4: {
      const green='#048858', dark='#044937';
      mark =
        p('M36 1 69 14V47L59 61 36 79 13 61 3 47V14Z',dark) +
        p('M36 5 66 16V46L57 59 36 75 15 59 6 46V16Z') +
        p('M36 7 64 18V45L55 57 36 72 17 57 8 45V18Z',green) +
        p('M8 45 19 26 36 39 53 26 64 45 55 57 36 72 17 57Z',dark) +
        p('M36 23 43 24 57 16 55 32 60 42 54 39 55 47 47 46 48 52 41 57 36 65 31 57 24 52 25 46 17 47 18 39 12 42 17 32 15 16 29 24Z') +
        mirror(
          p('M19 23 28 28 21 32ZM21 34 34 40 35 50 30 42 26 41Z',dark) +
          p('M24 38 31 40 29 41Z','#83e7a0') +
          p('M19 39 27 43 31 50 26 46 22 45Z',green)
        ) +
        p('M31 27 36 29 41 27 36 37Z',green) +
        p('M29 50 36 48 43 50 36 57Z',dark);
      break;
    }
    case 5: {
      const black='#191b25', yellow='#ffc400';
      mark =
        p('M3 5H69V39L63 57 36 78 9 57 3 39Z',black) +
        p('M6 8H66V39L60 55 36 74 12 55 6 39Z',yellow) +
        p('M9 11H63V38L57 53 36 70 15 53 9 38Z',black) +
        p('M11 13H29L11 38ZM61 38V28L40 64 55 52Z',yellow) +
        p('M35 14H56L40 34H54L19 63 30 43H17Z',yellow) +
        p('M35 14H42L23 40H19Z','#ffe68a');
      break;
    }
    case 6: {
      const navy='#0a315a', cyan='#12bfd9';
      mark = disk(35,navy) + disk(32,cyan) + disk(29.8,navy) +
        p('M9 48Q14 44 21 48T36 48Q43 44 51 48T63 48L60 54Q55 55 50 52T36 52Q29 56 21 52T12 54Z',cyan) +
        p('M36 15a8 8 0 1 0 0 16 8 8 0 1 0 0-16M33 28H39V35H51V40H39V56Q48 53 51 45L47 44 57 38 59 51 55 48Q50 59 36 64Q22 59 17 48L13 51 15 38 25 44 21 45Q24 53 33 56V40H21V35H33Z') +
        p('M36 19a4 4 0 1 0 0 8 4 4 0 1 0 0-8',navy) +
        star(19,28,.46,cyan) + star(53,28,.46,cyan);
      break;
    }
    default: {
      const dark='#8d0928', red='#dc1238';
      mark =
        p('M3 5H69V36Q69 61 36 78Q3 61 3 36Z',dark) +
        p('M6 8H66V36Q66 60 36 74Q6 60 6 36Z') +
        p('M8 10H64V36Q64 58 36 72Q8 58 8 36Z',red) +
        p('M8 15H64V19H8ZM8 24H64V28H8ZM8 33H64V36H8ZM10 42H62L60 46H12ZM15 51H57L53 55H19ZM24 60H48L43 64H29Z',dark) +
        star(36,37,2.7,dark) + star(36,37,2.35) + star(36,37,1,red);
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" width="72" height="80" viewBox="0 0 72 80">' + mark + '</svg>';
}
