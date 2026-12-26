"""The whole map build: python3 data/build/run.py [step name ...]. Inputs in data/in, tiles in public/world."""
import importlib
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
STEPS = ["1_import", "2_layout", "3_ground", "4_buildings", "5_street", "6_tiles"]


def main():
    only = sys.argv[1:] or STEPS
    for name in STEPS:
        if name not in only:
            continue
        t = time.time()
        note = importlib.import_module(name).main()
        print(f"PASS {name}: {note} ({time.time() - t:.1f} s)")


main()
