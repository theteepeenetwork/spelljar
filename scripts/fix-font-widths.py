#!/usr/bin/env python3
"""Give an OpenType (CFF) font the same letter widths in both places it keeps them.

A CFF font stores each glyph's advance width twice: in the `hmtx` table and inside the glyph's
own outline program. Storyjar Joined was exported with the second set left at zero. macOS reads
`hmtx`, so it looked right there; Windows reads the outline's width, so in Edge and Chrome on
Windows every letter of a word was drawn on top of the one before (11 December 2026).

This copies each `hmtx` width into the outline. Shapes, joins and metrics are untouched.
Run it on any new cut of the font before committing it:

    pip install fonttools brotli
    python3 scripts/fix-font-widths.py src/styles/fonts/storyjar-joined-*.woff2
"""
import sys
from fontTools.pens.basePen import NullPen
from fontTools.ttLib import TTFont


def cff_width(charstring):
    charstring.draw(NullPen())  # running the program is what works out the width
    return charstring.width


TAKES = {"rmoveto": 2, "hmoveto": 1, "vmoveto": 1, "endchar": 0}


def has_width(program):
    """A width, when written, is one extra number before the first operator."""
    count = 0
    for item in program:
        if isinstance(item, str):
            if item in TAKES:
                return count == TAKES[item] + 1
            return count % 2 == 1  # hstem, vstem, hintmask and friends take pairs
        count += 1
    return False


def fix(path):
    font = TTFont(path)
    top = font["CFF "].cff.topDictIndex[0]
    strings = top.CharStrings
    advances = font["hmtx"].metrics
    changed = 0
    for name in font.getGlyphOrder():
        cs = strings[name]
        private = cs.private
        want = advances[name][0]
        cs.decompile()
        if cff_width(cs) == want:
            continue
        program = list(cs.program)
        if has_width(program):
            program[0] = want - private.nominalWidthX  # ours all say 0 here
        elif want != private.defaultWidthX:
            program.insert(0, want - private.nominalWidthX)
        cs.program = program
        cs.width = want
        changed += 1
    font.save(path)
    # Read it back: every glyph must now agree with hmtx.
    check = TTFont(path)
    back = check["CFF "].cff.topDictIndex[0].CharStrings
    wrong = [g for g in check.getGlyphOrder() if cff_width(back[g]) != check["hmtx"].metrics[g][0]]
    if wrong:
        raise SystemExit(f"{path}: {len(wrong)} glyphs still disagree, e.g. {wrong[:5]}")
    print(f"{path}: {changed} widths written, {len(check.getGlyphOrder())} glyphs agree")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    for p in sys.argv[1:]:
        fix(p)
