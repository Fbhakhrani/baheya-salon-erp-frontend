"""Runs every end-to-end flow in turn and stops at the first that fails.

    E2E_PASSWORD=... python3 e2e/run_all.py            # all flows
    E2E_PASSWORD=... python3 e2e/run_all.py till desk  # some of them
"""
import os
import subprocess
import sys

FLOWS = ['features', 'setup', 'branches', 'till', 'desk', 'calendar_day', 'chatter', 'reports', 'money_forms', 'accounting_reports', 'bills', 'transfers', 'compensation', 'walk_ins', 'sorting', 'employee', 'purchasing']
here = os.path.dirname(os.path.abspath(__file__))

for name in sys.argv[1:] or FLOWS:
    print(f'== {name}', flush=True)
    if subprocess.run([sys.executable, os.path.join(here, f'{name}.py')], cwd=here).returncode:
        sys.exit(f'{name} failed')
print('ALL FLOWS OK')
