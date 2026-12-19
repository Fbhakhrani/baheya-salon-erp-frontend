"""Settings shared by the end-to-end flows, from the environment:

  E2E_BASE_URL   the app to test (default http://127.0.0.1:5173)
  E2E_PASSWORD   the password of the test users (required)
  E2E_OWNER, E2E_CASHIER, E2E_ACCOUNTS   their emails (default owner@ / cashier@ / accounts@baheya.local)
  E2E_CHROMIUM   a Chromium to use instead of Playwright's own
  E2E_OUT        where screenshots go (default e2e/output)
"""
import os

BASE = os.environ.get('E2E_BASE_URL', 'http://127.0.0.1:5173').rstrip('/')
PASSWORD = os.environ.get('E2E_PASSWORD', '')
OWNER = os.environ.get('E2E_OWNER', 'owner@baheya.local')
CASHIER = os.environ.get('E2E_CASHIER', 'cashier@baheya.local')
ACCOUNTS = os.environ.get('E2E_ACCOUNTS', 'accounts@baheya.local')
OUT = os.path.join(os.environ.get('E2E_OUT', os.path.join(os.path.dirname(__file__), 'output')), '')
os.makedirs(OUT, exist_ok=True)

if not PASSWORD:
    raise SystemExit('Set E2E_PASSWORD to the test users\' password.')


def launch_options() -> dict:
    """Playwright's own Chromium, or the one in E2E_CHROMIUM."""
    path = os.environ.get('E2E_CHROMIUM')
    return {'executable_path': path} if path else {}


# Calls the API from inside the page, with its session and XSRF cookie.
API = """async ([method, url, body]) => {
  const xsrf = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/)||[])[1]||'');
  const r = await fetch('/api/v1'+url, {method, headers:{'Accept':'application/json','Content-Type':'application/json','X-XSRF-TOKEN':xsrf}, credentials:'include', body: body? JSON.stringify(body): undefined});
  return {status: r.status, body: await r.json().catch(()=>null)};
}"""
