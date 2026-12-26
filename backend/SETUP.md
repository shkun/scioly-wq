# Connect the Google Sheet

1. At [sheets.new](https://sheets.new), make a Sheet and name it "SciOly WQ progress".
2. Choose Extensions > Apps Script. Delete what is there, paste all of `Code.gs`, and save.
3. Choose Deploy > New deployment. Click the gear and pick Web app.
4. Set "Execute as" to **Me** and "Who has access" to **Anyone**. Click Deploy.
5. Click Authorize access and pick your account. If Google says the app isn't verified, choose Advanced, then continue. The script is your own, and it can open only this one Sheet.
6. Copy the Web app URL. It ends in `/exec`. Put it in `site/data/settings.json` as `"api"`.

After changing `Code.gs` later: Deploy > Manage deployments > pencil > Version: New version > Deploy. This keeps the same URL.

Answer keys never go in this Sheet. They get their own private one.

## Online tests

`Tests.gs` belongs in the private Sheet that holds the answer keys. Open that Sheet and repeat steps 2 to 5 with `Tests.gs`, then put its address in `settings.json` as `"testsApi"`.

To grade written answers, open the "To grade" tab and type points in the last column. Scores on the site update by themselves.

To add a test: put the questions, without answers, in `site/data/tests/`, list it in `settings.json`, and add its answers to the first tab of the private Sheet.
