"""Reorders option objects in a practice exam so key letters are evenly spread and multi-select combos vary.

Moves whole options (text + note) and relabels ids, so keys stay attached to their content.
Usage: python3 scripts/shuffle-exam-options.py src/data/exams/exam-1.json [...]
"""
import json
import random
import sys


def balanced(letters, n, rng):
    out = [letters[i % len(letters)] for i in range(n)]
    rng.shuffle(out)
    return out


def main(path):
    rng = random.Random(path)  # deterministic per file
    qs = json.load(open(path))
    singles = [q for q in qs if len(q['correct']) == 1]
    targets = iter(balanced('abcd', len(singles), rng))
    for q in qs:
        n = len(q['options'])
        keys = [o for o in q['options'] if o['id'] in q['correct']]
        others = [o for o in q['options'] if o['id'] not in q['correct']]
        rng.shuffle(others)
        if len(keys) == 1:
            slots = [next(targets)]
        else:
            slots = sorted(rng.sample('abcdef'[:n], len(keys)))
        rng.shuffle(keys)
        order = [None] * n
        for k, s in zip(keys, slots):
            order['abcdef'.index(s)] = k
        it = iter(others)
        order = [o if o else next(it) for o in order]
        q['correct'] = sorted('abcdef'[i] for i, o in enumerate(order) if any(o is k for k in keys))
        q['options'] = [{**o, 'id': 'abcdef'[i]} for i, o in enumerate(order)]
    json.dump(qs, open(path, 'w'), indent=2, ensure_ascii=False)


for p in sys.argv[1:]:
    main(p)
