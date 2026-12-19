# End-to-end flows

Browser flows that use the app as staff do, from the screen: the till, the supervisor desk, the
calendar, a record's chatter, reports, purchasing, the money forms, branches and setup. Each one
fails on a wrong figure, an error toast or a browser console error.

They run against a copy with the salon's data (services, staff, clients and stock), such as the
local copy or the demo; they create their own test records (QA names) and cancel what they book.

```bash
pip install playwright && python3 -m playwright install chromium
E2E_PASSWORD=... python3 e2e/run_all.py                  # every flow, against http://127.0.0.1:5173
E2E_BASE_URL=https://demo.example E2E_PASSWORD=... python3 e2e/run_all.py till desk
```

See `support.py` for the other settings. Screenshots go to `e2e/output/` (not committed).
