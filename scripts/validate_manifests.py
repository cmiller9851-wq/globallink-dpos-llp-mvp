#!/usr/bin/env python3
"""Structural validation only; does not verify settlement/payment/counterparty claims."""
import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
errors = []
for p in sorted(root.rglob("*.json")):
    if any(x in p.parts for x in ("node_modules", "artifacts", "cache")): continue
    try: json.loads(p.read_text())
    except Exception as e: errors.append(f"{p.relative_to(root)}: invalid JSON: {e}")
trust = root / "MASTER_TRUST_MANIFEST.json"
try:
    d = json.loads(trust.read_text())
    if d.get("fraud_filters") != "ENABLED": errors.append("fraud_filters must be ENABLED")
    if d.get("inflow_policy") != "ALLOW_LEGITIMATE_ONLY": errors.append("inflow_policy must be ALLOW_LEGITIMATE_ONLY")
except Exception as e: errors.append(f"MASTER_TRUST_MANIFEST.json: {e}")
for name in ("contracts/LLP.sol", "contracts/Controller.sol", "contracts/ERC20Mock.sol"):
    if not (root / name).exists(): errors.append(f"missing {name}")
if errors:
    print("\n".join(errors)); sys.exit(1)
print("Manifests structurally valid (settlement/payment claims not verified).")
