# Fastest Phone Normalizer

![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)
![rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/usb-star001/fastest-phone-normalizer/rank.svg)
![reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/usb-star001/fastest-phone-normalizer/reward.svg)

Entry for the make.fun bounty [Fastest Phone Normalizer](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984).

A Node 22 program that normalizes messy international phone numbers to
E.164 form (or `INVALID`), following the bounty's seven steps and its
table of 46 calling codes exactly: extension dropping, noise stripping,
`+` / `00` / `011` / no-prefix reading, trunk-zero handling (Italy keeps
its 0), and per-country national-number lengths.

## How it runs

`main.ts` is a one-line CommonJS trampoline into `normalize.cjs`, so Node
does not pay TypeScript type-stripping over the whole program at startup.
The program reads the single file in the input directory
(`MAKEFUN_INPUT_DIR`, default `/input`) and writes the matching `.out`
file to the output directory (`MAKEFUN_OUTPUT_DIR`, default `/output`).

## Design

- One pass over the input bytes into one preallocated output buffer:
  no per-line strings, no regular expressions, no allocation in the
  scan loop.
- Digits of the current line collect in a reused 64-byte array; a line
  settled as INVALID jumps straight to its line feed.
- The 46 calling codes are packed into two flat lookup tables
  (2-digit and 3-digit codes): code length, Italy flag, trunk flag and
  a bitmask of allowed national-number lengths in one integer.
- Extension tails (`x`, `ext`, `ext.`, `extension`, `#`, 1-6 digits) are
  validated in place with case-folding bit operations.
- Valid answers are emitted byte by byte from the digit array; the
  common no-trunk case is a single contiguous copy.

Verified against all four public examples (including the 52,000-line
practice test), an edge suite covering every step and table row, and
40,000 fuzz lines against an independent slow reference implementation.
