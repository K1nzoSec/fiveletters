import { describe, expect, it } from 'vitest';
import { hardModeError, keyStates, scoreGuess, shuffledOrder } from './game';
import { ANSWERS } from './words/answers';
import { ALLOWED } from './words/allowed';

const s = (guess: string, answer: string) =>
  scoreGuess(guess, answer)
    .map((m) => (m === 'correct' ? 'G' : m === 'present' ? 'Y' : '.'))
    .join('');

describe('scoreGuess', () => {
  it('marks an exact match all green', () => {
    expect(s('apple', 'apple')).toBe('GGGGG');
  });

  it('marks letters that are not in the answer', () => {
    expect(s('dusty', 'apple')).toBe('.....');
  });

  it('marks letters in the wrong spot yellow', () => {
    expect(s('leapt', 'apple')).toBe('YYYY.');
  });

  it('does not over-count a repeated guess letter', () => {
    // THOSE has one E, already used by the green E, so the other Es stay gray
    expect(s('geese', 'those')).toBe('...GG');
    // STEAM has one E in the 3rd spot: only the first E in the guess turns yellow
    expect(s('eerie', 'steam')).toBe('Y....');
    expect(s('eerie', 'crate')).toBe('..Y.G');
  });

  it('prefers the exact match over an earlier copy', () => {
    // answer APPLE has one L at index 3; guess LLAMA has L at 0 and 1
    expect(s('llama', 'apple')).toBe('Y.Y..');
    expect(s('hello', 'world')).toBe('...GY');
  });

  it('handles repeated letters in the answer', () => {
    expect(s('paper', 'apple')).toBe('YYGY.');
    expect(s('puppy', 'apple')).toBe('Y.G..');
  });
});

describe('hardModeError', () => {
  const guesses = ['crane'];
  const marks = [scoreGuess('crane', 'react')];

  it('accepts a guess that uses all hints', () => {
    expect(hardModeError('trace', guesses, marks)).toBeNull();
  });

  it('requires green letters to stay in place', () => {
    // CRANE vs REACT: A is green (3rd letter)
    expect(hardModeError('cream', guesses, marks)).toBe('3rd letter must be A');
  });

  it('requires yellow letters to be used', () => {
    expect(hardModeError('rhaps', guesses, marks)).toBe('Guess must use C');
  });
});

describe('keyStates', () => {
  it('keeps the best mark for each key', () => {
    const g = ['eerie', 'crate'];
    const m = [scoreGuess('eerie', 'crate'), scoreGuess('crate', 'crate')];
    const k = keyStates(g, m);
    expect(k.get('e')).toBe('correct');
    expect(k.get('i')).toBe('absent');
    expect(k.get('c')).toBe('correct');
  });
});

describe('shuffledOrder', () => {
  it('returns every index once', () => {
    const order = shuffledOrder(50);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i));
  });
});

describe('word lists', () => {
  const allowed = new Set(ALLOWED.split(' '));

  it('has unique 5-letter answers with meanings that players can type', () => {
    const seen = new Set<string>();
    for (const [word, meaning] of ANSWERS) {
      expect(word).toMatch(/^[a-z]{5}$/);
      expect(meaning.length).toBeGreaterThan(0);
      expect(seen.has(word), `duplicate ${word}`).toBe(false);
      expect(allowed.has(word), `${word} not in allowed list`).toBe(true);
      seen.add(word);
    }
    expect(ANSWERS.length).toBeGreaterThan(300);
  });
});
