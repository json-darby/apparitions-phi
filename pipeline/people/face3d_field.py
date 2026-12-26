"""a face solved on its own two portraits, kept one file a person in solved/: <name>.json the body maker's shapes, <name>.npy the last fraction no shape reaches"""
import json, os
import numpy as np
AT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "solved")


def has(n): return os.path.exists(f"{AT}/{n}.json")
def shape(n): return json.load(open(f"{AT}/{n}.json"))["shape"]
def raw(n): return json.load(open(f"{AT}/{n}.json"))["raw"]
def yaw(n): return json.load(open(f"{AT}/{n}.json")).get("yaw")
def keep(n, raw_, yaw_): json.dump(dict(yaw=yaw_, raw=raw_, shape=[(m, x) for k, x in raw_.items() for m in k.split("|")]), open(f"{AT}/{n}.json", "w"), indent=1)
def field(n): f = f"{AT}/{n}.npy"; return np.load(f).astype("f") if os.path.exists(f) else 0
def add(n, d): np.save(f"{AT}/{n}.npy", (field(n) + d).astype("f"))
