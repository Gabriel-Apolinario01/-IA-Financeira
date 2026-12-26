"""Read runtime settings during the transition from LAS to FinPilot."""
import os


def finpilot_env(name, default=None):
    current = os.environ.get("FINPILOT_" + name)
    legacy = os.environ.get("LAS_" + name)
    if current is not None and legacy is not None and current != legacy:
        raise ValueError(f"Configuração conflitante para FINPILOT_{name} e LAS_{name}.")
    return current if current is not None else legacy if legacy is not None else default


def required_env(name):
    value = finpilot_env(name)
    if not value:
        raise ValueError(f"Configure FINPILOT_{name}.")
    return value
