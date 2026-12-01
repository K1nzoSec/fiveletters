export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type Mark = 'correct' | 'present' | 'absent';

/**
 * Colors each letter of a guess. Repeated letters are handled like this:
 * exact matches are counted first, then remaining copies of a letter are
 * marked "present" only while the answer still has unused copies of it.
 */
export function scoreGuess(guess: string, answer: string): Mark[] {
  const marks: Mark[] = Array(answer.length).fill('absent');
  const left = new Map<string, number>();

  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) marks[i] = 'correct';
    else left.set(answer[i], (left.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < answer.length; i++) {
    if (marks[i] === 'correct') continue;
    const n = left.get(guess[i]) ?? 0;
    if (n > 0) {
      marks[i] = 'present';
      left.set(guess[i], n - 1);
    }
  }
  return marks;
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th'];

/**
 * Hard mode: green letters must stay in place, and yellow letters must be used.
 * Returns a short message for the player, or null when the guess is fine.
 */
export function hardModeError(
  guess: string,
  guesses: readonly string[],
  marks: readonly Mark[][],
): string | null {
  for (let r = 0; r < guesses.length; r++) {
    const word = guesses[r];
    const row = marks[r];
    for (let i = 0; i < word.length; i++) {
      if (row[i] === 'correct' && guess[i] !== word[i]) {
        return `${ORDINAL[i]} letter must be ${word[i].toUpperCase()}`;
      }
    }
    const need = new Map<string, number>();
    for (let i = 0; i < word.length; i++) {
      if (row[i] !== 'absent') need.set(word[i], (need.get(word[i]) ?? 0) + 1);
    }
    for (const [letter, n] of need) {
      const have = [...guess].filter((c) => c === letter).length;
      if (have < n) return `Guess must use ${letter.toUpperCase()}`;
    }
  }
  return null;
}

const RANK: Record<Mark, number> = { absent: 1, present: 2, correct: 3 };

/** Keyboard colors: each key keeps the best result seen so far. */
export function keyStates(guesses: readonly string[], marks: readonly Mark[][]): Map<string, Mark> {
  const states = new Map<string, Mark>();
  guesses.forEach((word, r) => {
    [...word].forEach((letter, i) => {
      const mark = marks[r][i];
      const prev = states.get(letter);
      if (!prev || RANK[mark] > RANK[prev]) states.set(letter, mark);
    });
  });
  return states;
}

/** Fisher–Yates shuffle of 0..n-1. */
export function shuffledOrder(n: number, random: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
