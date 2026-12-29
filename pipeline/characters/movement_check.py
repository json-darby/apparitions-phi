"""Measures every movement file on the plain skeleton: length, collarbone and chest movement, foot sliding, and how alive it is."""
import bpy, sys, glob, os, math, json, numpy as np
R = sys.argv[sys.argv.index("--") + 1]; O = sys.argv[sys.argv.index("--") + 2]; out = json.load(open(O)) if os.path.exists(O) else {}
for f in sorted(sum((glob.glob(f"{R}/{d}/*.fbx") for d in ("walks", "dances", "moves", "pack")), [])):
    n = os.path.basename(f)[:-8]
    if n in out: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.import_scene.fbx(filepath=f); a = next(o for o in bpy.data.objects if o.type == "ARMATURE"); act = a.animation_data.action; f0, f1 = map(int, act.frame_range); fps = bpy.context.scene.render.fps / bpy.context.scene.render.fps_base; P = {}
        B = {k: next((b for b in a.pose.bones if b.name.endswith(k)), None) for k in ("Pelvis", "Spine2", "L Clavicle", "R Clavicle", "L UpperArm", "R UpperArm", "L Foot", "R Foot", "L Toe0", "R Toe0", "Head", "L Finger1", "L Hand", "R Hand", "Neck")}; miss = [k for k, b in B.items() if b is None]
        T = {k: [] for k in B if B[k]}; st = max(1, (f1 - f0) // 900); fr = range(f0, f1 + 1, st)
        for t in fr:
            bpy.context.scene.frame_set(t)
            for k in T: T[k].append(np.array(a.matrix_world @ B[k].matrix))
        T = {k: np.array(v) for k, v in T.items()}; h = np.ptp(np.concatenate([T["Head"][:, :3, 3], T["L Toe0"][:, :3, 3]]), 0).max(); u = 1.62 / h; dt = st / fps; pos = lambda k: T[k][:, :3, 3] * u; Rm = lambda k: T[k][:, :3, :3] / np.linalg.norm(T[k][:, :3, :3], axis=1, keepdims=True)
        def spread(M): m = M.mean(0); U, _, V = np.linalg.svd(m); m = U @ V; return np.degrees(np.arccos(np.clip((np.einsum("tij,ij->t", M, m) - 1) / 2, -1, 1)))
        rel = lambda k, p: np.einsum("tji,tjk->tik", Rm(p), Rm(k)); q = lambda x: round(float(np.percentile(x, 95)), 1); slide = []
        for s in "LR":
            p = pos(s + " Toe0"); z = p[:, 2]; low = z < np.percentile(z, 5) + .012; v = np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1) / dt; g = low[1:] & low[:-1]; slide += [float(np.median(v[g])) * 100] if g.sum() > 3 else []
        out[n] = dict(seconds=round((f1 - f0) / fps, 1), fps=round(fps), collarbone=[q(spread(rel(s + " Clavicle", "Spine2"))) for s in "LR"], chest_vs_hips=q(spread(rel("Spine2", "Pelvis"))), head=q(spread(rel("Head", "Spine2"))), hands_cm=[round(float(np.ptp(pos(s + " Hand") - pos("Spine2"), 0).max()) * 100) for s in "LR"], fingers=q(spread(rel("L Finger1", "L Hand"))) if B["L Finger1"] else None, foot_slide_cm_s=[round(x, 1) for x in slide], loop_gap_deg=round(float(max(np.degrees(np.arccos(np.clip((np.trace(Rm(k)[0].T @ Rm(k)[-1]) - 1) / 2, -1, 1))) for k in ("Spine2", "L UpperArm", "R UpperArm", "Head"))), 1), missing=miss)
    except Exception as e: out[n] = dict(error=repr(e)[:200])
    json.dump(out, open(O, "w"), indent=0); print("DID", n, out[n], flush=True)
